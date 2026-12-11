import { STARTER_ROUTINES, STARTER_SCHEDULE, STARTER_TRAINING_NOTES } from "@/lib/fitness-library";

// A whole gym program: routines, weekly split and notes. Used by built-in
// presets (below) and by programs the user saves (gym_programs.data).

export type ProgramRoutine = {
  name: string;
  focus: string;
  color: string;
  estimatedMin: number;
  notes?: string;
  exercises: { name: string; sets: number; reps: [number, number]; restSec?: number; provisional?: boolean; notes?: string }[];
};

export type ProgramDay = { weekday: number; routine?: string; label?: string; notes?: string; startMin?: number };

export type ProgramData = {
  routines: ProgramRoutine[];
  /** weekday 0 = Monday … 6 = Sunday */
  schedule: ProgramDay[];
  trainingNotes?: string;
};

export type GymPreset = ProgramData & {
  slug: string;
  name: string;
  description: string;
  daysPerWeek: number;
  level: "Beginner" | "Intermediate" | "Advanced";
};

const rest = (weekday: number, label = "Rest", notes?: string): ProgramDay => ({ weekday, label, notes });

export const GYM_PRESETS: GymPreset[] = [
  {
    slug: "pull-push-legs-5",
    name: "Pull · Push · Legs",
    description: "5 days. Two pull, two push, one leg day. Wednesday rest, easy cardio Sunday.",
    daysPerWeek: 5,
    level: "Intermediate",
    routines: STARTER_ROUTINES,
    schedule: STARTER_SCHEDULE,
    trainingNotes: STARTER_TRAINING_NOTES,
  },
  {
    slug: "upper-lower-4",
    name: "Upper / Lower",
    description: "4 days. Each muscle twice a week. Great balance of strength and recovery.",
    daysPerWeek: 4,
    level: "Intermediate",
    routines: [
      {
        name: "Upper A",
        focus: "Chest, back, shoulders, arms",
        color: "sand",
        estimatedMin: 60,
        exercises: [
          { name: "Barbell bench press", sets: 3, reps: [5, 8], restSec: 150 },
          { name: "Barbell / Pendlay row", sets: 3, reps: [6, 10], restSec: 120 },
          { name: "Machine / dumbbell shoulder press", sets: 2, reps: [8, 12] },
          { name: "Lat pulldown", sets: 2, reps: [10, 12] },
          { name: "Hammer curl", sets: 2, reps: [10, 15], restSec: 60 },
          { name: "Triceps pushdown", sets: 2, reps: [10, 15], restSec: 60 },
        ],
      },
      {
        name: "Lower A",
        focus: "Quads, hamstrings, calves",
        color: "sage",
        estimatedMin: 60,
        exercises: [
          { name: "Barbell squat", sets: 3, reps: [5, 8], restSec: 180 },
          { name: "Romanian deadlift", sets: 3, reps: [8, 10], restSec: 120 },
          { name: "Leg press", sets: 2, reps: [10, 15] },
          { name: "Seated hamstring curl", sets: 2, reps: [10, 15], restSec: 75 },
          { name: "Calf raise", sets: 3, reps: [10, 20], restSec: 60 },
        ],
      },
      {
        name: "Upper B",
        focus: "Back, chest, shoulders, arms",
        color: "sky",
        estimatedMin: 60,
        exercises: [
          { name: "Pull-up", sets: 3, reps: [6, 10], restSec: 120 },
          { name: "Incline dumbbell press", sets: 3, reps: [8, 12], restSec: 120 },
          { name: "Seated cable row", sets: 2, reps: [10, 12] },
          { name: "Lateral raise", sets: 3, reps: [12, 20], restSec: 60 },
          { name: "Incline dumbbell curl", sets: 2, reps: [10, 15], restSec: 60 },
          { name: "Overhead triceps extension", sets: 2, reps: [10, 15], restSec: 60 },
        ],
      },
      {
        name: "Lower B",
        focus: "Glutes, quads, hamstrings",
        color: "teal",
        estimatedMin: 55,
        exercises: [
          { name: "Hip thrust", sets: 3, reps: [8, 12], restSec: 120 },
          { name: "Leg press", sets: 3, reps: [10, 15], restSec: 120 },
          { name: "Leg extension", sets: 2, reps: [12, 15], restSec: 75 },
          { name: "Seated hamstring curl", sets: 3, reps: [10, 15], restSec: 75 },
          { name: "Calf raise", sets: 3, reps: [10, 20], restSec: 60 },
        ],
      },
    ],
    schedule: [
      { weekday: 0, routine: "Upper A", startMin: 19 * 60 },
      { weekday: 1, routine: "Lower A", startMin: 19 * 60 },
      rest(2, "Rest / easy walking"),
      { weekday: 3, routine: "Upper B", startMin: 19 * 60 },
      { weekday: 4, routine: "Lower B", startMin: 19 * 60 },
      rest(5, "Easy cardio", "20-40 min walk or cycle"),
      rest(6),
    ],
    trainingNotes: "Working sets exclude warm-ups.\nAim for 1-2 reps in reserve.\nAdd weight when you hit the top of the rep range on every set.",
  },
  {
    slug: "full-body-3",
    name: "Full body",
    description: "3 days. Simple and effective. Best if you're starting out or short on time.",
    daysPerWeek: 3,
    level: "Beginner",
    routines: [
      {
        name: "Full body A",
        focus: "Squat, press, row",
        color: "sky",
        estimatedMin: 55,
        exercises: [
          { name: "Barbell squat", sets: 3, reps: [5, 8], restSec: 150 },
          { name: "Barbell bench press", sets: 3, reps: [5, 8], restSec: 150 },
          { name: "Seated cable row", sets: 3, reps: [8, 12] },
          { name: "Lateral raise", sets: 2, reps: [12, 20], restSec: 60 },
          { name: "Plank", sets: 2, reps: [30, 60], restSec: 60, notes: "Seconds" },
        ],
      },
      {
        name: "Full body B",
        focus: "Hinge, pull, press",
        color: "olive",
        estimatedMin: 55,
        exercises: [
          { name: "Romanian deadlift", sets: 3, reps: [6, 10], restSec: 150 },
          { name: "Lat pulldown", sets: 3, reps: [8, 12] },
          { name: "Machine / dumbbell shoulder press", sets: 3, reps: [8, 12] },
          { name: "Leg press", sets: 2, reps: [10, 15] },
          { name: "Hammer curl", sets: 2, reps: [10, 15], restSec: 60 },
        ],
      },
    ],
    schedule: [
      { weekday: 0, routine: "Full body A", startMin: 19 * 60 },
      rest(1, "Rest / walk"),
      { weekday: 2, routine: "Full body B", startMin: 19 * 60 },
      rest(3, "Rest / walk"),
      { weekday: 4, routine: "Full body A", startMin: 19 * 60 },
      rest(5, "Easy cardio", "30 min, conversational pace"),
      rest(6),
    ],
    trainingNotes: "Alternate A and B each session.\nStop 2 reps before failure.\nWalk 7-8k steps daily.",
  },
  {
    slug: "ppl-6",
    name: "Push · Pull · Legs ×2",
    description: "6 days. High volume for experienced lifters with time to train.",
    daysPerWeek: 6,
    level: "Advanced",
    routines: [
      {
        name: "Push",
        focus: "Chest, shoulders, triceps",
        color: "sand",
        estimatedMin: 65,
        exercises: [
          { name: "Barbell bench press", sets: 4, reps: [5, 8], restSec: 150 },
          { name: "Incline dumbbell press", sets: 3, reps: [8, 12] },
          { name: "Machine / dumbbell shoulder press", sets: 3, reps: [8, 12] },
          { name: "Cable fly", sets: 2, reps: [12, 15], restSec: 60 },
          { name: "Lateral raise", sets: 4, reps: [12, 20], restSec: 60 },
          { name: "Triceps pushdown", sets: 3, reps: [10, 15], restSec: 60 },
        ],
      },
      {
        name: "Pull",
        focus: "Back, biceps, rear delts",
        color: "sky",
        estimatedMin: 65,
        exercises: [
          { name: "Deadlift", sets: 3, reps: [3, 6], restSec: 180 },
          { name: "Pull-up", sets: 3, reps: [6, 10], restSec: 120 },
          { name: "Seated cable row", sets: 3, reps: [8, 12] },
          { name: "Face pull", sets: 3, reps: [12, 20], restSec: 60 },
          { name: "Incline dumbbell curl", sets: 3, reps: [10, 15], restSec: 60 },
          { name: "Hammer curl", sets: 2, reps: [10, 15], restSec: 60 },
        ],
      },
      {
        name: "Legs",
        focus: "Quads, hamstrings, glutes, calves",
        color: "sage",
        estimatedMin: 70,
        exercises: [
          { name: "Barbell squat", sets: 4, reps: [5, 8], restSec: 180 },
          { name: "Romanian deadlift", sets: 3, reps: [8, 10], restSec: 120 },
          { name: "Leg press", sets: 3, reps: [10, 15] },
          { name: "Seated hamstring curl", sets: 3, reps: [10, 15], restSec: 75 },
          { name: "Leg extension", sets: 2, reps: [12, 15], restSec: 75 },
          { name: "Calf raise", sets: 4, reps: [10, 20], restSec: 60 },
        ],
      },
    ],
    schedule: [
      { weekday: 0, routine: "Push", startMin: 19 * 60 },
      { weekday: 1, routine: "Pull", startMin: 19 * 60 },
      { weekday: 2, routine: "Legs", startMin: 19 * 60 },
      { weekday: 3, routine: "Push", startMin: 19 * 60 },
      { weekday: 4, routine: "Pull", startMin: 19 * 60 },
      { weekday: 5, routine: "Legs", startMin: 10 * 60 },
      rest(6, "Rest", "Full rest or an easy walk"),
    ],
    trainingNotes: "Aim for 1-2 reps in reserve.\nDeload every 6-8 weeks.",
  },
  {
    slug: "ppl-upper-lower-5",
    name: "Push · Pull · Legs · Upper · Lower",
    description: "5 days. Push, pull and legs, then upper and lower. Thursday and Sunday for recovery.",
    daysPerWeek: 5,
    level: "Intermediate",
    routines: [
      {
        name: "Push",
        focus: "Upper chest, delts, triceps",
        color: "sand",
        estimatedMin: 120,
        exercises: [
          { name: "Incline dumbbell press", sets: 3, reps: [6, 10], restSec: 150, notes: "Keep shoulder blades supported; press up and slightly inward." },
          { name: "Machine chest press", sets: 3, reps: [8, 12], restSec: 150, notes: "Set handles near mid-chest; keep shoulders down." },
          { name: "Low-to-high cable fly", sets: 2, reps: [12, 15], restSec: 75, notes: "Sweep handles upward and inward with softly bent elbows." },
          { name: "Dumbbell shoulder press", sets: 2, reps: [8, 12], restSec: 150, notes: "Press overhead without excessive back arch." },
          { name: "Cable lateral raise", sets: 3, reps: [12, 20], restSec: 75, notes: "Lead with the elbow; raise to shoulder height." },
          { name: "Rope triceps pushdown", sets: 3, reps: [10, 15], restSec: 75, notes: "Pin elbows by your sides; extend without swinging." },
          { name: "Overhead triceps extension", sets: 3, reps: [10, 15], restSec: 75, notes: "Keep upper arms stable; straighten elbows overhead." },
        ],
      },
      {
        name: "Pull",
        focus: "Back, rear delts, biceps",
        color: "sky",
        estimatedMin: 120,
        exercises: [
          { name: "Lat pulldown", sets: 3, reps: [8, 12], restSec: 150, notes: "Pull elbows down toward ribs; avoid rocking." },
          { name: "Chest-supported row", sets: 3, reps: [8, 12], restSec: 150, notes: "Keep chest supported and drive elbows back." },
          { name: "Seated cable row", sets: 2, reps: [10, 12], restSec: 150, notes: "Pull toward lower ribs without leaning back excessively." },
          { name: "Reverse pec deck", sets: 3, reps: [12, 20], restSec: 75, notes: "Open arms out to the sides; avoid shrugging." },
          { name: "Incline dumbbell curl", sets: 3, reps: [10, 12], restSec: 75, notes: "Keep upper arms still and lower under control." },
          { name: "Hammer curl", sets: 3, reps: [10, 15], restSec: 75, notes: "Keep palms facing inward throughout." },
          { name: "Preacher curl", sets: 2, reps: [10, 12], restSec: 75, notes: "Keep upper arms on the pad; avoid bouncing at the bottom." },
        ],
      },
      {
        name: "Legs",
        focus: "Quad-dominant, glutes",
        color: "sage",
        estimatedMin: 120,
        exercises: [
          { name: "Hack squat", sets: 3, reps: [8, 12], restSec: 150, notes: "Keep back against the pad; knees track over toes." },
          { name: "Leg press", sets: 3, reps: [10, 12], restSec: 150, notes: "Lower only as far as you can keep hips on the pad." },
          { name: "Leg extension", sets: 3, reps: [12, 15], restSec: 75, notes: "Align the knee with the machine pivot." },
          { name: "Seated leg curl", sets: 3, reps: [10, 15], restSec: 75, notes: "Keep hips seated; bend knees against the pad." },
          { name: "Hip thrust", sets: 3, reps: [10, 12], restSec: 150, notes: "Use your hip thrust machine; finish with ribs down." },
          { name: "Standing calf raise", sets: 3, reps: [12, 20], restSec: 75, notes: "Lower heels slowly; rise onto the balls of your feet." },
        ],
      },
      {
        name: "Upper",
        focus: "Upper chest, back, shoulders, arms",
        color: "teal",
        estimatedMin: 120,
        exercises: [
          { name: "Incline dumbbell press", sets: 3, reps: [8, 12], restSec: 150, notes: "Keep shoulder blades supported; press up and slightly inward." },
          { name: "Neutral-grip lat pulldown", sets: 3, reps: [8, 12], restSec: 150, notes: "Use palms-facing grip; draw elbows down." },
          { name: "Machine chest press", sets: 2, reps: [10, 12], restSec: 150, notes: "Set handles near mid-chest; keep shoulders down." },
          { name: "Chest-supported row", sets: 2, reps: [10, 12], restSec: 150, notes: "Keep chest supported; drive elbows back." },
          { name: "Dumbbell lateral raise", sets: 3, reps: [12, 20], restSec: 75, notes: "Raise arms in a comfortable arc without shrugging." },
          { name: "Reverse pec deck", sets: 2, reps: [12, 20], restSec: 75, notes: "Open arms out to the sides; avoid shrugging." },
          { name: "Preacher curl", sets: 3, reps: [10, 12], restSec: 75, notes: "Keep upper arms on pad; control the lowering." },
          { name: "Cable triceps extension", sets: 2, reps: [10, 15], restSec: 75, notes: "Keep elbows still and extend fully." },
        ],
      },
      {
        name: "Lower",
        focus: "Glutes, hamstrings, quads",
        color: "olive",
        estimatedMin: 120,
        exercises: [
          { name: "Dumbbell Romanian deadlift", sets: 3, reps: [8, 12], restSec: 150, notes: "Hinge at the hips with soft knees and neutral spine." },
          { name: "Hip thrust", sets: 3, reps: [8, 12], restSec: 150, notes: "Use your hip thrust machine; finish with ribs down." },
          { name: "Bulgarian split squat", sets: 3, reps: [8, 12], restSec: 150, notes: "Reps per leg. Keep front foot planted; lower the rear knee." },
          { name: "Lying leg curl", sets: 3, reps: [10, 15], restSec: 75, notes: "Keep hips on the pad and curl the heels upward." },
          { name: "Hip abduction", sets: 2, reps: [15, 20], restSec: 75, notes: "Press knees outward without rocking your torso." },
          { name: "Seated calf raise", sets: 3, reps: [12, 20], restSec: 75, notes: "Move through a controlled full ankle range." },
          { name: "Cable crunch", sets: 2, reps: [12, 15], restSec: 75, notes: "Curl ribs toward pelvis rather than just hinging at hips." },
        ],
      },
    ],
    schedule: [
      { weekday: 0, routine: "Push", startMin: 18 * 60 },
      { weekday: 1, routine: "Pull", startMin: 18 * 60 },
      { weekday: 2, routine: "Legs", startMin: 18 * 60 },
      rest(3, "Recovery"),
      { weekday: 4, routine: "Upper", startMin: 18 * 60 },
      { weekday: 5, routine: "Lower", startMin: 18 * 60 },
      rest(6, "Recovery"),
    ],
    trainingNotes:
      "Ramp up first.\nWeek 1: Push, Pull and Legs only, 1-2 sets per exercise.\nWeek 2: add Upper and Lower if recovered.\nWeek 3+: full target only when recovery is good.\nKeep 2-3 reps in reserve at first.\nRest 2-3 min on compounds, 60-90 s on isolation.",
  },
];

export const getPreset = (slug: string) => GYM_PRESETS.find((p) => p.slug === slug);
