"""FireReady learning features: the leveled fire-safety quiz and the evacuation-plan data.

This module has no web-framework code, so it can be tested on its own.

Safety rules used here:
- Quiz questions are GENERAL fire-safety knowledge, not building-specific instructions.
- An evacuation plan is building-specific. It is only shown to the public as part of a guide that
  passed the publication gate (owner consent + reviewer). The built-in plan in SAMPLE_PLAN is
  fictional and is always marked "sample": it must never be presented as a real route.
"""
from __future__ import annotations

import json
import math

# ---------------------------------------------------------------------------
# Quiz: levels and question bank
# ---------------------------------------------------------------------------

BANK_VERSION = 2          # stored in PRAGMA user_version; bump when the question bank changes
PASS_RATIO = 0.75         # a level is passed with at least 75% correct

LEVELS = [
    {"level": 1, "key": "prepared", "title": "Be prepared",
     "summary": "What to know before a fire ever happens.",
     "badge": "Prepared", "icon": "🧭",
     "reminder": "Know two ways out, where the extinguisher is, and where the assembly area is."},
    {"level": 2, "key": "alarm", "title": "When the alarm sounds",
     "summary": "What to do in the first minutes of a fire.",
     "badge": "Alarm Ready", "icon": "🚨",
     "reminder": "Alert others, get out fast, stay low under smoke, and never use a lift."},
    {"level": 3, "key": "outside", "title": "Out and safe",
     "summary": "What to do after you get out, and which information to trust.",
     "badge": "Safe Outside", "icon": "🏁",
     "reminder": "Go to the assembly area, stay there, and never go back inside."},
]

# Each question: level, topic, prompt, choices, correct index, explanation (why the answer is right),
# feedback per choice (why that choice is right or wrong).
QUESTION_BANK = [
    # ----- Level 1: Be prepared -----
    {"level": 1, "topic": "Know your building",
     "prompt": "You just moved into a boarding house. What fire-safety information should you find out first?",
     "choices": ["Where the exits, fire extinguisher and assembly area are",
                 "The Wi-Fi password",
                 "Which room is the biggest"],
     "correct": 0,
     "explanation": "Knowing the exits, the extinguisher and the assembly area before an emergency saves precious time. Ask the caretaker and read the posted plan.",
     "feedback": ["Correct. This is what you need when every second counts.",
                  "The Wi-Fi password won't help you get out. Learn the exits, the extinguisher and the assembly area first.",
                  "Room size doesn't matter in a fire. What matters is how to get out and where to meet."]},
    {"level": 1, "topic": "Reliable information",
     "prompt": "Which is the most reliable source for YOUR building's evacuation information?",
     "choices": ["A random social-media comment",
                 "Currently posted or authorized building instructions",
                 "Someone's guess"],
     "correct": 1,
     "explanation": "Building-specific information must come from posted instructions or an authorized building representative.",
     "feedback": ["Social-media comments are not checked and may describe a different building.",
                  "Correct. Posted or authorized instructions were checked for your building.",
                  "A guess can send you toward a blocked or dangerous exit."]},
    {"level": 1, "topic": "Two ways out",
     "prompt": "How many ways out of your floor should you know?",
     "choices": ["Only the main door",
                 "At least two, in case one is blocked",
                 "None, just follow the other boarders"],
     "correct": 1,
     "explanation": "Fire or smoke can block your usual exit, so know a second way out ahead of time.",
     "feedback": ["If the main door is blocked by fire or smoke, you need another way out.",
                  "Correct. A second way out is your backup if the first one is blocked.",
                  "Others may panic or go the wrong way. Know the exits yourself."]},
    {"level": 1, "topic": "Preventing fires",
     "prompt": "You see an extension cord with too many plugs and it feels warm. What is the safest action?",
     "choices": ["Ignore it, it still works",
                 "Cover it with a blanket so nobody trips",
                 "Unplug some devices and tell the caretaker"],
     "correct": 2,
     "explanation": "An overloaded, warm cord can start a fire. Reduce the load and report it so it can be fixed.",
     "feedback": ["A warm, overloaded cord is a common cause of fires. Don't ignore it.",
                  "Covering a warm cord traps heat and makes a fire more likely.",
                  "Correct. Less load means less heat, and the caretaker can fix the problem."]},
    # ----- Level 2: When the alarm sounds -----
    {"level": 2, "topic": "First action",
     "prompt": "You hear the fire alarm, or someone shouts \"Fire!\". What should you do first?",
     "choices": ["Finish what you are doing, then check",
                 "Alert others and leave right away by the nearest safe exit",
                 "Hide in your room and lock the door"],
     "correct": 1,
     "explanation": "A fire can spread in minutes. Warn others on the way and get out immediately.",
     "feedback": ["Waiting wastes the few minutes you have to get out safely.",
                  "Correct. Warn others and get out right away.",
                  "Hiding traps you inside. Leave the building."]},
    {"level": 2, "topic": "Smoke",
     "prompt": "There is smoke in the hallway. How should you move?",
     "choices": ["Stay low, below the smoke, and go to the nearest exit",
                 "Stand up straight and run through it",
                 "Stop and wait for the smoke to clear"],
     "correct": 0,
     "explanation": "Smoke and hot gases rise, so the cleaner, cooler air is near the floor.",
     "feedback": ["Correct. The air near the floor is cleaner, so stay low.",
                  "Standing up puts your face in the hottest, most toxic smoke.",
                  "Smoke usually gets worse, not better. Keep moving low to the exit."]},
    {"level": 2, "topic": "Closed doors",
     "prompt": "Before you open a closed door during a fire, what should you do?",
     "choices": ["Kick it open as fast as you can",
                 "Feel the door and the knob with the back of your hand",
                 "Open it wide to let air in"],
     "correct": 1,
     "explanation": "If the door or knob is hot, fire may be on the other side. Keep it closed and use another way out.",
     "feedback": ["Opening a door with fire behind it can let flames and smoke rush in.",
                  "Correct. A hot door means fire behind it. Use another way out.",
                  "Fresh air feeds a fire. Check the door for heat first."]},
    {"level": 2, "topic": "Lifts and stairs",
     "prompt": "Should you use a lift (elevator) during a fire?",
     "choices": ["Yes, it is faster",
                 "Only if it is still working",
                 "No, use the stairs"],
     "correct": 2,
     "explanation": "A lift can stop between floors or open onto the fire. Always use the stairs.",
     "feedback": ["Fast is not safe here. Power can fail and trap you inside.",
                  "A lift that works now can stop or open onto the fire floor seconds later.",
                  "Correct. Stairs are the safe way down during a fire."]},
    {"level": 2, "topic": "Using an extinguisher",
     "prompt": "If a fire is SMALL and you have a clear exit behind you, where do you aim the extinguisher?",
     "choices": ["At the base of the fire",
                 "At the top of the flames",
                 "At the smoke"],
     "correct": 0,
     "explanation": "Remember PASS: Pull the pin, Aim at the base, Squeeze the handle, Sweep side to side. If the fire grows, leave.",
     "feedback": ["Correct. Aim at the base, where the fuel is burning.",
                  "The flames are not the source. Aim at the base where the fuel is.",
                  "Spraying smoke does nothing to the burning fuel. Aim at the base."]},
    {"level": 2, "topic": "Clothes on fire",
     "prompt": "Your clothes catch fire. What should you do?",
     "choices": ["Run to find water",
                 "Stop, drop and roll",
                 "Wave your arms to put it out"],
     "correct": 1,
     "explanation": "Stop where you are, drop to the ground, cover your face, and roll to smother the flames.",
     "feedback": ["Running feeds the fire with more air and makes it worse.",
                  "Correct. Stop, drop, cover your face and roll.",
                  "Waving your arms fans the flames."]},
    # ----- Level 3: Out and safe -----
    {"level": 3, "topic": "Assembly area",
     "prompt": "You are out of the building. Where should you go?",
     "choices": ["Back to your room to get your phone",
                 "To the designated assembly area, and stay there",
                 "Anywhere far away, without telling anyone"],
     "correct": 1,
     "explanation": "At the assembly area the caretaker can count who is out and tell firefighters who may still be inside.",
     "feedback": ["Never go back inside for belongings. Things can be replaced, you can't.",
                  "Correct. Stay there so everyone can be counted.",
                  "If nobody knows you are out, firefighters may risk their lives searching for you."]},
    {"level": 3, "topic": "Someone still inside",
     "prompt": "A friend may still be inside the burning building. What should you do?",
     "choices": ["Go back in to find them",
                 "Tell the caretaker or firefighters right away where they might be",
                 "Wait quietly and hope they come out"],
     "correct": 1,
     "explanation": "Never go back into a burning building. Firefighters have the gear and training to search safely.",
     "feedback": ["Going back in can cost two lives instead of one.",
                  "Correct. Give firefighters the information so they can search safely.",
                  "Waiting quietly wastes time. Report it right away."]},
    {"level": 3, "topic": "Emergency hotline",
     "prompt": "What is the national emergency hotline in the Philippines?",
     "choices": ["143", "8888", "911"],
     "correct": 2,
     "explanation": "911 is the national emergency hotline. Also save your local fire station's number from your building's approved guide.",
     "feedback": ["143 is not an emergency number.",
                  "8888 is the citizens' complaint hotline, not for emergencies.",
                  "Correct. Call 911 once you are safe."]},
    {"level": 3, "topic": "When technology fails",
     "prompt": "If a phone or website is unavailable during an emergency, what should you rely on?",
     "choices": ["Wait for the website to load",
                 "On-site safety signs and official instructions",
                 "Choose an unfamiliar shortcut"],
     "correct": 1,
     "explanation": "An app is a supplement, not an emergency navigation tool. Posted signs and responders come first.",
     "feedback": ["Never wait for a website during a fire. Every second counts.",
                  "Correct. Signs and official instructions work even without a phone.",
                  "An unfamiliar shortcut can lead to a dead end or a blocked area."]},
    {"level": 3, "topic": "Verified routes",
     "prompt": "Who should confirm an assembly point or route before it is published as verified?",
     "choices": ["Anyone who guesses",
                 "An authorized building representative",
                 "An anonymous online commenter"],
     "correct": 1,
     "explanation": "Only an authorized building representative can confirm the real exits and assembly area of a building.",
     "feedback": ["A guessed route could lead people into danger.",
                  "Correct. The owner or an authorized caretaker knows the real layout.",
                  "Anonymous comments can't be checked, so they can't be trusted."]},
]

KEY_REMINDERS = [
    "Know at least two ways out of your floor.",
    "Alert others and leave right away when the alarm sounds.",
    "Stay low under smoke. The cleaner air is near the floor.",
    "Feel doors with the back of your hand before opening them.",
    "Never use a lift (elevator) during a fire. Use the stairs.",
    "Go to the assembly area and stay there so you can be counted.",
    "Never go back inside a burning building.",
    "Call 911 once you are safe.",
]


def pass_mark(total: int) -> int:
    """Number of correct answers needed to pass a level of `total` questions."""
    return max(1, math.ceil(total * PASS_RATIO))


def _columns(conn, table):
    return {row[1] for row in conn.execute(f"PRAGMA table_info({table})").fetchall()}


def migrate_and_seed(conn) -> None:
    """Add new columns to older databases and load the current question bank.

    Safe to run every start. Attempts and sites are kept. The question rows are replaced only when
    the bank version changes, because no other table points to question ids.
    """
    q_cols = _columns(conn, "questions")
    if "level" not in q_cols:
        conn.execute("ALTER TABLE questions ADD COLUMN level INTEGER NOT NULL DEFAULT 1")
    if "topic" not in q_cols:
        conn.execute("ALTER TABLE questions ADD COLUMN topic TEXT NOT NULL DEFAULT ''")
    if "feedback_json" not in q_cols:
        conn.execute("ALTER TABLE questions ADD COLUMN feedback_json TEXT NOT NULL DEFAULT '[]'")
    a_cols = _columns(conn, "attempts")
    if "level" not in a_cols:
        conn.execute("ALTER TABLE attempts ADD COLUMN level INTEGER")
    if "passed" not in a_cols:
        conn.execute("ALTER TABLE attempts ADD COLUMN passed INTEGER")
    if "evac_plan" not in _columns(conn, "sites"):
        conn.execute("ALTER TABLE sites ADD COLUMN evac_plan TEXT NOT NULL DEFAULT ''")

    current = conn.execute("PRAGMA user_version").fetchone()[0]
    count = conn.execute("SELECT COUNT(*) FROM questions").fetchone()[0]
    if current < BANK_VERSION or count == 0:
        conn.execute("DELETE FROM questions")
        conn.executemany(
            "INSERT INTO questions(prompt, choices_json, correct_idx, explanation, level, topic, feedback_json)"
            " VALUES(?,?,?,?,?,?,?)",
            [(q["prompt"], json.dumps(q["choices"]), q["correct"], q["explanation"], q["level"], q["topic"],
              json.dumps(q["feedback"])) for q in QUESTION_BANK])
        conn.execute(f"PRAGMA user_version = {BANK_VERSION}")


def question_rows_to_game(rows) -> list[dict]:
    """Turn question rows into the data the quiz game needs (answers included for instant feedback)."""
    out = []
    for r in rows:
        r = dict(r)
        out.append({"id": r["id"], "level": r["level"], "topic": r["topic"], "prompt": r["prompt"],
                    "choices": json.loads(r["choices_json"]), "correct": r["correct_idx"],
                    "explanation": r["explanation"], "feedback": json.loads(r["feedback_json"] or "[]")})
    return out


def levels_payload(questions: list[dict]) -> list[dict]:
    """Level info for the game, with the number of questions and the pass mark."""
    out = []
    for lv in LEVELS:
        n = sum(1 for q in questions if q["level"] == lv["level"])
        if n:
            out.append({**lv, "count": n, "pass_mark": pass_mark(n)})
    return out


class QuizError(ValueError):
    """Raised when a submitted level attempt is not valid."""


def score_level(questions: list[dict], level: int, answers: list) -> dict:
    """Score one level attempt on the server. `questions` come from the database.

    `answers` must contain exactly one answer for every question of the level:
    [{"id": <question id>, "choice": <index>}, ...]
    """
    level_qs = [q for q in questions if q["level"] == level]
    if not level_qs:
        raise QuizError("Unknown level")
    if not isinstance(answers, list) or len(answers) != len(level_qs):
        raise QuizError("Answer every question of the level")
    by_id = {q["id"]: q for q in level_qs}
    seen = {}
    for a in answers:
        if not isinstance(a, dict):
            raise QuizError("Invalid answer")
        qid, choice = a.get("id"), a.get("choice")
        if type(qid) is not int or type(choice) is not int or qid not in by_id or qid in seen:
            raise QuizError("Invalid answer")
        if not 0 <= choice < len(by_id[qid]["choices"]):
            raise QuizError("Invalid quiz option")
        seen[qid] = choice
    results = [{"id": q["id"], "correct": seen[q["id"]] == q["correct"], "correct_idx": q["correct"]}
               for q in level_qs]
    score = sum(r["correct"] for r in results)
    total = len(level_qs)
    mark = pass_mark(total)
    return {"level": level, "score": score, "total": total, "pass_mark": mark,
            "passed": score >= mark, "results": results}


# ---------------------------------------------------------------------------
# Evacuation plan (building-specific; must be approved through the publication gate)
# ---------------------------------------------------------------------------

PLAN_W, PLAN_H = 100, 74       # drawing units (schematic, not to scale)
MARKER_TYPES = ["exit", "extinguisher", "first_aid", "alarm", "stairs", "assembly"]
AREA_KINDS = ["room", "hall", "stairs", "outside"]
ROUTE_KINDS = ["primary", "alternative"]
LIMITS = {"chars": 30000, "areas": 40, "markers": 60, "starts": 10, "routes": 20, "points": 30,
          "steps": 15, "label": 60, "step": 220, "title": 120, "note": 300}

# Fictional plan for demonstrations ONLY. Always marked as a sample.
SAMPLE_PLAN = {
    "sample": True,
    "title": "SAMPLE two-storey boarding house (fictional)",
    "note": "Fictional layout for demonstration only. It is not a real building and must not be used in an emergency.",
    "areas": [
        {"label": "2nd floor", "kind": "hall", "x": 4, "y": 2, "w": 64, "h": 30},
        {"label": "Room U1", "kind": "room", "x": 14, "y": 4, "w": 13, "h": 10},
        {"label": "Room U2", "kind": "room", "x": 28, "y": 4, "w": 13, "h": 10},
        {"label": "Room U3", "kind": "room", "x": 42, "y": 4, "w": 13, "h": 10},
        {"label": "Room U4", "kind": "room", "x": 14, "y": 20, "w": 13, "h": 10},
        {"label": "Room U5", "kind": "room", "x": 28, "y": 20, "w": 13, "h": 10},
        {"label": "Stairs", "kind": "stairs", "x": 4, "y": 4, "w": 9, "h": 26},
        {"label": "Ground floor", "kind": "hall", "x": 4, "y": 36, "w": 64, "h": 30},
        {"label": "Room G1", "kind": "room", "x": 14, "y": 38, "w": 13, "h": 10},
        {"label": "Room G2", "kind": "room", "x": 28, "y": 38, "w": 13, "h": 10},
        {"label": "Kitchen", "kind": "room", "x": 42, "y": 38, "w": 13, "h": 10},
        {"label": "Room G3", "kind": "room", "x": 14, "y": 54, "w": 13, "h": 10},
        {"label": "Room G4", "kind": "room", "x": 42, "y": 54, "w": 13, "h": 10},
        {"label": "Stairs", "kind": "stairs", "x": 4, "y": 38, "w": 9, "h": 26},
        {"label": "Yard", "kind": "outside", "x": 70, "y": 2, "w": 28, "h": 70},
        {"label": "Side path", "kind": "outside", "x": 4, "y": 67, "w": 66, "h": 5},
    ],
    "markers": [
        {"type": "stairs", "x": 8.5, "y": 17, "label": "Stairs (2nd floor)"},
        {"type": "stairs", "x": 8.5, "y": 51, "label": "Stairs (ground floor)"},
        {"type": "alarm", "x": 46, "y": 17, "label": "Fire alarm (2nd floor)"},
        {"type": "extinguisher", "x": 58, "y": 17, "label": "Fire extinguisher (2nd floor)"},
        {"type": "alarm", "x": 46, "y": 51, "label": "Fire alarm (ground floor)"},
        {"type": "extinguisher", "x": 34, "y": 51, "label": "Fire extinguisher (ground floor)"},
        {"type": "first_aid", "x": 61, "y": 45, "label": "First-aid kit"},
        {"type": "exit", "x": 68, "y": 51, "label": "Main door"},
        {"type": "exit", "x": 34, "y": 66, "label": "Back door"},
        {"type": "assembly", "x": 86, "y": 12, "label": "Assembly area (sample open lot)"},
    ],
    "starts": [
        {"id": "up", "label": "2nd floor rooms (U1–U5)", "x": 34, "y": 17},
        {"id": "gf", "label": "Ground floor rooms (G1–G4)", "x": 22, "y": 51},
    ],
    "routes": [
        {"id": "up-main", "start": "up", "kind": "primary", "label": "Stairs, then the main door",
         "points": [[34, 17], [8.5, 17], [8.5, 51], [68, 51], [78, 51], [78, 12], [86, 12]],
         "steps": [
             {"text": "Leave your room and turn toward the stairs at the left end of the hallway.", "point": 1},
             {"text": "Go down the stairs to the ground floor. Hold the rail and stay low if there is smoke.", "point": 2},
             {"text": "Walk straight along the ground-floor hallway to the main door.", "point": 3},
             {"text": "Go out the main door into the yard.", "point": 4},
             {"text": "Walk along the yard to the assembly area. Stay there and wait to be counted.", "point": 6},
         ]},
        {"id": "up-back", "start": "up", "kind": "alternative", "label": "Stairs, then the back door",
         "points": [[34, 17], [8.5, 17], [8.5, 51], [34, 51], [34, 69.5], [78, 69.5], [78, 12], [86, 12]],
         "steps": [
             {"text": "Leave your room and turn toward the stairs at the left end of the hallway.", "point": 1},
             {"text": "Go down the stairs to the ground floor.", "point": 2},
             {"text": "The main door is blocked: turn right and go to the back door in the middle of the hallway.", "point": 3},
             {"text": "Go out the back door onto the side path.", "point": 4},
             {"text": "Follow the side path to the yard, then walk to the assembly area and stay there.", "point": 7},
         ]},
        {"id": "gf-main", "start": "gf", "kind": "primary", "label": "Main door",
         "points": [[22, 51], [68, 51], [78, 51], [78, 12], [86, 12]],
         "steps": [
             {"text": "Leave your room and turn right along the ground-floor hallway.", "point": 1},
             {"text": "Go out the main door into the yard.", "point": 2},
             {"text": "Walk along the yard to the assembly area. Stay there and wait to be counted.", "point": 4},
         ]},
        {"id": "gf-back", "start": "gf", "kind": "alternative", "label": "Back door",
         "points": [[22, 51], [34, 51], [34, 69.5], [78, 69.5], [78, 12], [86, 12]],
         "steps": [
             {"text": "The main door is blocked: go to the back door in the middle of the hallway.", "point": 1},
             {"text": "Go out the back door onto the side path.", "point": 2},
             {"text": "Follow the side path to the yard, then walk to the assembly area and stay there.", "point": 5},
         ]},
    ],
}


def _num(v, lo, hi, what, errors):
    if isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v):
        errors.append(f"{what} must be a number")
        return None
    if not lo <= v <= hi:
        errors.append(f"{what} must be between {lo} and {hi}")
        return None
    return round(float(v), 1)


def _text(v, limit, what, errors, required=True):
    if v is None and not required:
        return ""
    if not isinstance(v, str) or (required and not v.strip()):
        errors.append(f"{what} is required")
        return ""
    return v.strip()[:limit]


def validate_plan(raw: str):
    """Check an evacuation plan written as JSON. Returns (plan or None, list of errors).

    An empty text means "no plan". The returned plan is cleaned: only known fields are kept.
    """
    raw = (raw or "").strip()
    if not raw:
        return None, []
    if len(raw) > LIMITS["chars"]:
        return None, [f"The plan is too long (max {LIMITS['chars']} characters)"]
    try:
        data = json.loads(raw)
    except json.JSONDecodeError as e:
        return None, [f"The plan is not valid JSON (line {e.lineno}, column {e.colno})"]
    if not isinstance(data, dict):
        return None, ["The plan must be a JSON object"]
    errors: list[str] = []
    plan = {"sample": bool(data.get("sample", False)),
            "title": _text(data.get("title"), LIMITS["title"], "Plan title", errors, required=False),
            "note": _text(data.get("note"), LIMITS["note"], "Plan note", errors, required=False),
            "areas": [], "markers": [], "starts": [], "routes": []}

    def items(key):
        v = data.get(key, [])
        if not isinstance(v, list):
            errors.append(f"'{key}' must be a list")
            return []
        if len(v) > LIMITS[key]:
            errors.append(f"Too many {key} (max {LIMITS[key]})")
            return []
        return v

    for i, a in enumerate(items("areas"), 1):
        if not isinstance(a, dict):
            errors.append(f"Area {i} must be an object"); continue
        kind = a.get("kind", "room")
        if kind not in AREA_KINDS:
            errors.append(f"Area {i}: kind must be one of {', '.join(AREA_KINDS)}"); continue
        x = _num(a.get("x"), 0, PLAN_W, f"Area {i} x", errors); y = _num(a.get("y"), 0, PLAN_H, f"Area {i} y", errors)
        w = _num(a.get("w"), 1, PLAN_W, f"Area {i} w", errors); h = _num(a.get("h"), 1, PLAN_H, f"Area {i} h", errors)
        label = _text(a.get("label"), LIMITS["label"], f"Area {i} label", errors, required=False)
        if None not in (x, y, w, h):
            plan["areas"].append({"label": label, "kind": kind, "x": x, "y": y,
                                  "w": min(w, PLAN_W - x), "h": min(h, PLAN_H - y)})

    for i, m in enumerate(items("markers"), 1):
        if not isinstance(m, dict):
            errors.append(f"Marker {i} must be an object"); continue
        t = m.get("type")
        if t not in MARKER_TYPES:
            errors.append(f"Marker {i}: type must be one of {', '.join(MARKER_TYPES)}"); continue
        x = _num(m.get("x"), 0, PLAN_W, f"Marker {i} x", errors); y = _num(m.get("y"), 0, PLAN_H, f"Marker {i} y", errors)
        label = _text(m.get("label"), LIMITS["label"], f"Marker {i} label", errors)
        if x is not None and y is not None and label:
            plan["markers"].append({"type": t, "x": x, "y": y, "label": label})

    start_ids = set()
    for i, s in enumerate(items("starts"), 1):
        if not isinstance(s, dict):
            errors.append(f"Starting point {i} must be an object"); continue
        sid = s.get("id")
        if not isinstance(sid, str) or not sid.strip() or len(sid) > 30 or sid in start_ids:
            errors.append(f"Starting point {i} needs a unique short id"); continue
        x = _num(s.get("x"), 0, PLAN_W, f"Starting point {i} x", errors)
        y = _num(s.get("y"), 0, PLAN_H, f"Starting point {i} y", errors)
        label = _text(s.get("label"), LIMITS["label"], f"Starting point {i} label", errors)
        if x is not None and y is not None and label:
            start_ids.add(sid)
            plan["starts"].append({"id": sid, "label": label, "x": x, "y": y})

    route_ids = set()
    for i, r in enumerate(items("routes"), 1):
        if not isinstance(r, dict):
            errors.append(f"Route {i} must be an object"); continue
        rid, start, kind = r.get("id"), r.get("start"), r.get("kind", "primary")
        if not isinstance(rid, str) or not rid.strip() or len(rid) > 30 or rid in route_ids:
            errors.append(f"Route {i} needs a unique short id"); continue
        if start not in start_ids:
            errors.append(f"Route {i}: start must be the id of a starting point"); continue
        if kind not in ROUTE_KINDS:
            errors.append(f"Route {i}: kind must be primary or alternative"); continue
        label = _text(r.get("label"), LIMITS["label"], f"Route {i} label", errors)
        pts_raw = r.get("points")
        if not isinstance(pts_raw, list) or not 2 <= len(pts_raw) <= LIMITS["points"]:
            errors.append(f"Route {i}: points must be a list of 2 to {LIMITS['points']} [x, y] pairs"); continue
        pts = []
        for j, p in enumerate(pts_raw, 1):
            if not isinstance(p, list) or len(p) != 2:
                errors.append(f"Route {i} point {j} must be [x, y]"); pts = None; break
            x = _num(p[0], 0, PLAN_W, f"Route {i} point {j} x", errors)
            y = _num(p[1], 0, PLAN_H, f"Route {i} point {j} y", errors)
            if x is None or y is None:
                pts = None; break
            pts.append([x, y])
        if pts is None:
            continue
        steps_raw = r.get("steps")
        if not isinstance(steps_raw, list) or not 1 <= len(steps_raw) <= LIMITS["steps"]:
            errors.append(f"Route {i}: steps must be a list of 1 to {LIMITS['steps']} directions"); continue
        steps, last = [], 0
        for j, st in enumerate(steps_raw, 1):
            if not isinstance(st, dict):
                errors.append(f"Route {i} step {j} must be an object"); steps = None; break
            text = _text(st.get("text"), LIMITS["step"], f"Route {i} step {j} text", errors)
            pt = st.get("point")
            if type(pt) is not int or not last <= pt < len(pts):
                errors.append(f"Route {i} step {j}: point must be a point number from {last} to {len(pts) - 1}, in order")
                steps = None; break
            last = pt
            steps.append({"text": text, "point": pt})
        if steps is None:
            continue
        if steps[-1]["point"] != len(pts) - 1:
            errors.append(f"Route {i}: the last step must end at the last point (the assembly area)"); continue
        route_ids.add(rid)
        plan["routes"].append({"id": rid, "start": start, "kind": kind, "label": label, "points": pts, "steps": steps})

    if not plan["starts"]:
        errors.append("Add at least one starting point")
    for s in plan["starts"]:
        if not any(r["start"] == s["id"] and r["kind"] == "primary" for r in plan["routes"]):
            errors.append(f"Starting point '{s['label']}' needs a primary route")
    if not any(m["type"] == "assembly" for m in plan["markers"]):
        errors.append("Add the assembly area marker")
    if not any(m["type"] == "exit" for m in plan["markers"]):
        errors.append("Add at least one exit marker")
    return (None if errors else plan), errors


def plan_from_db(text: str):
    """Read a stored plan. Stored plans were validated on save; anything broken is ignored."""
    plan, errors = validate_plan(text or "")
    return plan if plan and not errors else None
