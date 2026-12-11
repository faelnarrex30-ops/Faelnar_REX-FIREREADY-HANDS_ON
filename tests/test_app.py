"""Unit/integration tests use temporary, fictional data only."""
import importlib
import os
import tempfile
from pathlib import Path
from fastapi.testclient import TestClient


def setup_client():
    td = tempfile.TemporaryDirectory()
    os.environ['FIREREADY_DB'] = str(Path(td.name) / 'test.sqlite3')
    import app
    app.DB_PATH = os.environ['FIREREADY_DB']
    app.init_db()
    return td, app, TestClient(app.app)


def test_health_and_home():
    td, mod, client = setup_client()
    try:
        assert client.get('/health').json()['status'] == 'ok'
        r = client.get('/')
        assert r.status_code == 200
        assert 'No boarding-house guides published yet' in r.text
    finally: td.cleanup()


def test_unverified_api_fails_closed():
    td, mod, client = setup_client()
    try:
        with mod.db() as conn:
            conn.execute("INSERT INTO sites(code,title,updated_at) VALUES(?,?,?)", ('demo','Fictional Test House',mod.iso_now()))
        assert client.get('/api/sites/demo').status_code == 409
        assert 'NOT VERIFIED' in client.get('/b/demo').text
    finally: td.cleanup()


def test_verified_api_and_admin_auth():
    td, mod, client = setup_client()
    try:
        assert client.get('/admin').status_code == 401
        with mod.db() as conn:
            conn.execute("INSERT INTO sites(code,title,guide,contacts,verified,verified_by,verified_at,updated_at) VALUES(?,?,?,?,?,?,?,?)",
                         ('testverified','Fictional Site', 'Only fictitious demonstration text', 'DEMO contacts', 1,
                          'Fictional representative', mod.iso_now(), mod.iso_now()))
            conn.execute("INSERT INTO users(username,password_hash,role,created_at) VALUES(?,?,?,?)",
                         ('testadmin',mod.password_hash('safe-password-123'),'admin',mod.iso_now()))
        data = client.get('/api/sites/testverified').json()
        assert data['status'] == 'verified_by_representative'
        assert 'Fictional' in data['title']
        qr=client.get('/qr/testverified.png')
        assert qr.status_code==200 and qr.headers['content-type']=='image/png'
        assert qr.content.startswith(b'\x89PNG')
        login_page = client.get('/admin/login')
        import re
        token = re.search(r'name="csrf" value="([^"]+)"',login_page.text).group(1)
        r=client.post('/admin/login', data={'csrf':token,'username':'testadmin','password':'safe-password-123'},follow_redirects=False)
        assert r.status_code == 303
        assert client.get('/admin').status_code == 200
    finally: td.cleanup()


def test_quiz_and_csrf():
    """No-JavaScript fallback: all questions on one page."""
    td, mod, client = setup_client()
    try:
        assert client.post('/knowledge-check',data={'q_1':'1'}).status_code == 403
        page=client.get('/knowledge-check').text
        import re
        token=re.search(r'name="csrf" value="([^"]+)"',page).group(1)
        with mod.db() as conn:
            qs=conn.execute('SELECT id, correct_idx FROM questions').fetchall()
        form={'csrf':token}
        form.update({f"q_{q['id']}": str(q['correct_idx']) for q in qs})
        r=client.post('/knowledge-check',data=form)
        assert r.status_code==200
        assert f'Your score: {len(qs)}/{len(qs)}' in r.text
        with mod.db() as conn:
            assert conn.execute('SELECT COUNT(*) AS n FROM attempts').fetchone()['n'] == 1
    finally: td.cleanup()


def test_quiz_game_levels_scoring_and_retry():
    """Guided quiz game: each finished level is scored by the server and stored anonymously."""
    import json, re
    td, mod, client = setup_client()
    try:
        page = client.get('/knowledge-check').text
        data = json.loads(re.search(r'id="quizData">(.*?)</script>', page, re.S).group(1))
        assert len(data['levels']) == 3 and len(data['questions']) == 15
        level1 = [q for q in data['questions'] if q['level'] == 1]
        good = [{'id': q['id'], 'choice': q['correct']} for q in level1]
        bad = [{'id': q['id'], 'choice': (q['correct'] + 1) % len(q['choices'])} for q in level1]
        # the CSRF token is required
        assert client.post('/knowledge-check/attempt', json={'level': 1, 'answers': good}).status_code == 403
        h = {'X-CSRF-Token': data['csrf']}
        # incomplete or invalid answers are refused
        assert client.post('/knowledge-check/attempt', json={'level': 1, 'answers': good[:1]}, headers=h).status_code == 400
        assert client.post('/knowledge-check/attempt', json={'level': 99, 'answers': good}, headers=h).status_code == 400
        # a failed attempt, then a retry that passes
        r = client.post('/knowledge-check/attempt', json={'level': 1, 'answers': bad}, headers=h).json()
        assert r['score'] == 0 and r['passed'] is False
        r = client.post('/knowledge-check/attempt', json={'level': 1, 'answers': good}, headers=h).json()
        assert r['score'] == len(level1) and r['passed'] is True and r['pass_mark'] == mod.features.pass_mark(len(level1))
        with mod.db() as conn:
            rows = conn.execute('SELECT level, passed FROM attempts ORDER BY id').fetchall()
            assert [(x['level'], x['passed']) for x in rows] == [(1, 0), (1, 1)]
    finally: td.cleanup()


def test_old_database_is_upgraded_without_losing_data():
    import sqlite3
    td, mod, client = setup_client()
    try:
        # simulate a database from the first version: 3 questions, no new columns
        path = os.environ['FIREREADY_DB'] + '.old'
        old = sqlite3.connect(path)
        old.executescript("""CREATE TABLE questions (id INTEGER PRIMARY KEY AUTOINCREMENT, prompt TEXT NOT NULL,
            choices_json TEXT NOT NULL, correct_idx INTEGER NOT NULL, explanation TEXT NOT NULL);
            CREATE TABLE attempts (id INTEGER PRIMARY KEY AUTOINCREMENT, score INTEGER NOT NULL, total INTEGER NOT NULL, completed_at TEXT NOT NULL);
            CREATE TABLE sites (id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT NOT NULL UNIQUE, title TEXT NOT NULL, updated_at TEXT NOT NULL);
            INSERT INTO questions(prompt,choices_json,correct_idx,explanation) VALUES('old','["a","b"]',1,'x');
            INSERT INTO attempts(score,total,completed_at) VALUES(3,3,'2026-12-01');
            INSERT INTO sites(code,title,updated_at) VALUES('old','Old site','2026-12-01');""")
        old.row_factory = sqlite3.Row
        mod.features.migrate_and_seed(old)
        assert old.execute('SELECT COUNT(*) n FROM questions').fetchone()['n'] == 15
        assert old.execute('SELECT COUNT(*) n FROM attempts').fetchone()['n'] == 1
        assert old.execute("SELECT evac_plan FROM sites").fetchone()['evac_plan'] == ''
        old.close()
    finally: td.cleanup()


def test_evacuation_plan_validation():
    import json
    from features import validate_plan, SAMPLE_PLAN
    plan, errors = validate_plan(json.dumps(SAMPLE_PLAN))
    assert errors == [] and plan['sample'] is True and len(plan['routes']) == 4
    assert validate_plan('')[0] is None and validate_plan('')[1] == []
    assert validate_plan('{bad')[1]
    no_assembly = json.loads(json.dumps(SAMPLE_PLAN))
    no_assembly['markers'] = [m for m in no_assembly['markers'] if m['type'] != 'assembly']
    assert 'Add the assembly area marker' in validate_plan(json.dumps(no_assembly))[1]
    bad_step = json.loads(json.dumps(SAMPLE_PLAN))
    bad_step['routes'][0]['steps'][-1]['point'] = 1
    assert validate_plan(json.dumps(bad_step))[1]


def test_draft_update_requires_owner_approval_and_records_history():
    import re
    td, mod, client = setup_client()
    try:
        with mod.db() as conn:
            conn.execute("INSERT INTO users(username,password_hash,role,created_at) VALUES(?,?,?,?)",
                         ('checker',mod.password_hash('test-long-password-123'),'admin',mod.iso_now()))
            conn.execute("INSERT INTO sites(code,title,updated_at) VALUES(?,?,?)",
                         ('sitecode','Fictional Location',mod.iso_now()))
        login_html=client.get('/admin/login').text
        token=re.search(r'name="csrf" value="([^"]+)"',login_html).group(1)
        assert client.post('/admin/login',data={
            'csrf':token,'username':'checker','password':'test-long-password-123'
        },follow_redirects=False).status_code==303
        page=client.get('/admin/site/1').text
        token=re.search(r'name="csrf" value="([^"]+)"',page).group(1)
        form={'csrf':token,'title':'Fictional Location','guide':'Demonstration text only',
              'contacts':'Demo contacts','assembly_description':'Demo only',
              'publish':'yes','verified_by':'Fake verifier'}
        assert client.post('/admin/site/1',data=form).status_code==400
        with mod.db() as conn:
            assert conn.execute('SELECT verified FROM sites WHERE id=1').fetchone()['verified']==0
            assert conn.execute('SELECT COUNT(*) AS n FROM guide_versions').fetchone()['n']==0
        form['owner_consent']='yes'
        assert client.post('/admin/site/1',data=form,follow_redirects=False).status_code==303
        with mod.db() as conn:
            site=conn.execute('SELECT verified,version FROM sites WHERE id=1').fetchone()
            assert site['verified']==1 and site['version']==2
            v=conn.execute('SELECT site_id,version FROM guide_versions').fetchone()
            assert v['site_id']==1 and v['version']==2
        assert client.get('/api/sites/sitecode').status_code==200
    finally:
        td.cleanup()


def test_evacuation_map_only_on_verified_guides_and_sample_rules():
    import json, re
    td, mod, client = setup_client()
    try:
        with mod.db() as conn:
            conn.execute("INSERT INTO users(username,password_hash,role,created_at) VALUES(?,?,?,?)",
                         ('mapper',mod.password_hash('test-long-password-123'),'admin',mod.iso_now()))
            conn.execute("INSERT INTO sites(code,title,updated_at) VALUES(?,?,?)", ('mapsite','Real House',mod.iso_now()))
        token=re.search(r'name="csrf" value="([^"]+)"',client.get('/admin/login').text).group(1)
        client.post('/admin/login',data={'csrf':token,'username':'mapper','password':'test-long-password-123'})
        token=re.search(r'name="csrf" value="([^"]+)"',client.get('/admin/site/1').text).group(1)
        sample=json.dumps(mod.features.SAMPLE_PLAN)
        form={'csrf':token,'title':'Real House','guide':'Demo text','contacts':'Demo contacts','assembly_description':'Demo',
              'verified_by':'Fictional reviewer','owner_consent':'yes','publish':'yes','evac_plan':sample}
        # a fictional sample plan cannot be published on a real-looking guide
        assert client.post('/admin/site/1',data=form,follow_redirects=False).status_code==400
        # an invalid plan is refused and nothing is saved
        assert client.post('/admin/site/1',data={**form,'title':'DEMO House','evac_plan':'{"starts":[]}'},follow_redirects=False).status_code==400
        with mod.db() as conn:
            assert conn.execute('SELECT version FROM sites WHERE id=1').fetchone()['version']==1
        # a clearly labeled demo guide can show the sample plan
        assert client.post('/admin/site/1',data={**form,'title':'DEMO House'},follow_redirects=False).status_code==303
        page=client.get('/b/mapsite').text
        assert 'id="evacData"' in page and 'SAMPLE LAYOUT' in page
        assert client.get('/api/sites/mapsite').json()['evacuation_plan']['sample'] is True
        # saved as a draft: the plan is hidden again
        draft={k:v for k,v in form.items() if k not in ('publish','owner_consent')}
        draft['title']='DEMO House'
        assert client.post('/admin/site/1',data=draft,follow_redirects=False).status_code==303
        page=client.get('/b/mapsite').text
        assert 'NOT VERIFIED' in page and 'evacData' not in page
        assert client.get('/evacuation-map/sample').status_code==200
    finally:
        td.cleanup()
