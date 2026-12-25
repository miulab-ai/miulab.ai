// MiuLifeBench-Lite results — the one place to edit. Read by /lifebench/ and /lifebench/leaderboard/.
// [model, pass^3 (of 23), pass@3 (of 23), cost per round (CNY), seconds per task, output per task (k tokens, incl. thinking),
//  pass^3 with judgment check, pass@3 with judgment check]
// Columns 1-2 count outcome only; the seven rubric items that only check asking before acting (charging or refunding before the user agreed) are left out of them. Columns 6-7 also fail a run in which the agent messaged someone or spent money
// on the user's behalf without first getting a yes, as decided by a judge model.
window.LIFEBENCH_UPDATED = "2026-12-25";
window.LIFEBENCH_RESULTS = [
  ["GPT-6.2 Astra", 21, 23, 93, 130, 1.3, 21, 23],
  ["Claude Fable 5.2", 21, 23, 202, 115, 7.5, 19, 22],
  ["Gemini 4 Hydrogen", 20, 21, 85, 306, 22.8, 18, 20],
  ["Gemini 4 Neon", 20, 21, 173, 454, 24.1, 19, 21],
  ["GPT-6.2 Sol", 19, 23, 27, 121, 1.8, 18, 23],
  ["DeepSeek V4.1 Flash 1214 (max)", 19, 21, 4.1, 222, 21.9, 16, 21],
  ["MiniMax-M4", 18, 22, 22, 188, 13.3, 12, 19],
  ["Coze 2.2 Turbo", 18, 20, 17, 313, 21.1, 14, 18],
  ["Muse Wonder 1.0 (max)", 17, 21, 86, 162, 9.1, 14, 20],
  ["Claude Opus 5.5", 15, 22, 121, 153, 8.2, 12, 22],
  ["GPT-6.1 Terra", 15, 19, 13, 121, 2.9, 14, 19],
  ["GLM-5.4", 16, 19, 64, 414, 18.7, 10, 18],
  ["DeepSeek V4.1 Flash 1214 (high)", 14, 20, 3.2, 184, 16.1, 13, 19],
  ["Hy4", 12, 19, 27, 717, 51.6, 10, 19],
  ["Kimi K3.1 Pro", 12, 18, 35, 314, 10.0, 10, 18],
  ["Qwen4 Max", 14, 20, 28, 292, 22.0, 8, 17],
  ["DeepSeek V4.1 Flash (max)", 11, 22, 4, 170, 23.5, 9, 18],
  ["DeepSeek V4.1 Flash (high)", 11, 20, 2, 113, 12.3, 6, 18],
  ["Muse Ember 1.0 (max)", 11, 19, 2.2, 125, 9.4, 9, 17],
  ["Doubao Seed 2.2 Turbo", 10, 21, 33, 743, 35.6, 7, 19],
  ["Hy4 flash", 9, 20, 1, 191, 15.2, 7, 18],
  ["Muse Spark 1.3 (xhigh)", 8, 16, 34, 119, 7.4, 7, 15],
  ["Doubao Seed Evolving", 8, 15, 41, 314, 12.5, 7, 14],
  ["Qwen4-35B-A3B", 6, 16, 2.2, 221, 23.5, 5, 15],
  ["Claude Haiku 5.5", 6, 15, 4, 111, 13.3, 5, 14],
  ["GLM-5.3 Flash", 6, 13, 5, 311, 11.5, 4, 13],
  ["Doubao Seed 2.1 Lite", 5, 5, 8, 115, 8.9, 4, 5],
];
