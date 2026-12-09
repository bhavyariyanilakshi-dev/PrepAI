// XP, streaks, badges, weekly challenges and notifications — all driven by real completed activities.
import { all, get, run } from '../db.js';

export const BADGES = {
  first_assessment: { name: 'First Step', icon: '🎯', desc: 'Completed your first assessment' },
  perfect_score: { name: 'Perfectionist', icon: '💯', desc: 'Scored 100% in an assessment (min. 5 questions)' },
  ten_assessments: { name: 'Consistent Learner', icon: '📚', desc: 'Completed 10 assessments' },
  streak_3: { name: 'On a Roll', icon: '🔥', desc: '3-day preparation streak' },
  streak_7: { name: 'Week Warrior', icon: '🏆', desc: '7-day preparation streak' },
  first_accepted: { name: 'Hello, World', icon: '💻', desc: 'First fully accepted coding solution' },
  five_solved: { name: 'Problem Solver', icon: '🧩', desc: 'Solved 5 different coding problems' },
  first_interview: { name: 'Interview Ready', icon: '🤖', desc: 'Completed your first AI mock interview' },
  interview_80: { name: 'Smooth Talker', icon: '🎤', desc: 'Scored 80%+ in a mock interview' },
  resume_analyzed: { name: 'Polished Profile', icon: '📄', desc: 'Analyzed your resume' },
  xp_500: { name: 'Rising Star', icon: '⭐', desc: 'Earned 500 XP' },
  xp_2000: { name: 'Placement Pro', icon: '🚀', desc: 'Earned 2000 XP' },
  planner_10: { name: 'Planner', icon: '🗓️', desc: 'Completed 10 study-plan tasks' },
};

const today = () => new Date().toISOString().slice(0, 10);

/** Record an activity, award XP, update streak and evaluate badges. Returns newly earned badges. */
export async function recordActivity(userId, type, description, xp = 0, refId = null) {
  await run('INSERT INTO activities (user_id, type, description, xp, ref_id) VALUES (?, ?, ?, ?, ?)', [userId, type, description, xp, refId]);
  const u = await get('SELECT xp, streak, best_streak, last_active_date FROM users WHERE id = ?', [userId]);
  const t = today();
  let streak = u.streak;
  if (u.last_active_date !== t) {
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    streak = u.last_active_date === yesterday ? u.streak + 1 : 1;
  }
  await run('UPDATE users SET xp = xp + ?, streak = ?, best_streak = GREATEST(best_streak, ?), last_active_date = ? WHERE id = ?', [xp, streak, streak, t, userId]);
  return await checkBadges(userId);
}

export async function checkBadges(userId) {
  const u = await get('SELECT xp, streak FROM users WHERE id = ?', [userId]);
  const nAssess = (await get("SELECT COUNT(*) AS c FROM assessments WHERE user_id = ? AND status = 'submitted'", [userId])).c;
  const perfect = (await get("SELECT COUNT(*) AS c FROM assessments WHERE user_id = ? AND status = 'submitted' AND percentage = 100 AND (correct + incorrect + unattempted) >= 5", [userId])).c;
  const solved = (await get("SELECT COUNT(DISTINCT problem_id) AS c FROM coding_submissions WHERE user_id = ? AND status = 'accepted'", [userId])).c;
  const interviews = await get("SELECT COUNT(*) AS c, MAX(overall_percentage) AS best FROM interviews WHERE user_id = ? AND status = 'completed'", [userId]);
  const resume = (await get('SELECT COUNT(*) AS c FROM resume_analyses WHERE user_id = ?', [userId])).c;
  const tasks = (await get("SELECT COUNT(*) AS c FROM study_tasks WHERE user_id = ? AND status = 'done'", [userId])).c;
  const conditions = {
    first_assessment: nAssess >= 1, ten_assessments: nAssess >= 10, perfect_score: perfect >= 1,
    streak_3: u.streak >= 3, streak_7: u.streak >= 7,
    first_accepted: solved >= 1, five_solved: solved >= 5,
    first_interview: interviews.c >= 1, interview_80: (interviews.best || 0) >= 80,
    resume_analyzed: resume >= 1, xp_500: u.xp >= 500, xp_2000: u.xp >= 2000, planner_10: tasks >= 10,
  };
  const earned = new Set((await all('SELECT badge_key FROM badges_earned WHERE user_id = ?', [userId])).map((r) => r.badge_key));
  const fresh = [];
  for (const [key, ok] of Object.entries(conditions)) {
    if (ok && !earned.has(key)) {
      await run('INSERT INTO badges_earned (user_id, badge_key) VALUES (?, ?) ON CONFLICT DO NOTHING', [userId, key]);
      await notify(userId, `Badge unlocked: ${BADGES[key].icon} ${BADGES[key].name}`, BADGES[key].desc, '/profile');
      fresh.push({ key, ...BADGES[key] });
    }
  }
  return fresh;
}

export async function notify(userId, title, body = null, link = null) {
  await run('INSERT INTO notifications (user_id, title, body, link) VALUES (?, ?, ?, ?)', [userId, title, body, link]);
}

function weekStart() {
  const d = new Date();
  const day = (d.getUTCDay() + 6) % 7; // Monday = 0
  d.setUTCDate(d.getUTCDate() - day);
  return d.toISOString().slice(0, 10);
}

export async function weeklyChallenges(userId) {
  const ws = weekStart();
  const count = async (type) => (await get('SELECT COUNT(*) AS c FROM activities WHERE user_id = ? AND type = ? AND created_at >= ?', [userId, type, ws])).c;
  const solvedThisWeek = (await get("SELECT COUNT(DISTINCT problem_id) AS c FROM coding_submissions WHERE user_id = ? AND status = 'accepted' AND created_at >= ?", [userId, ws])).c;
  return [
    { key: 'assess5', title: 'Complete 5 assessments', progress: await count('assessment'), target: 5, xp: 50 },
    { key: 'code3', title: 'Solve 3 coding problems', progress: solvedThisWeek, target: 3, xp: 60 },
    { key: 'interview1', title: 'Finish 1 AI mock interview', progress: await count('interview'), target: 1, xp: 40 },
    { key: 'tasks7', title: 'Complete 7 study-plan tasks', progress: await count('task'), target: 7, xp: 35 },
  ].map((c) => ({ ...c, progress: Math.min(c.progress, c.target), completed: c.progress >= c.target, weekStart: ws }));
}

export async function gamificationSummary(userId) {
  const u = await get('SELECT xp, streak, best_streak, last_active_date FROM users WHERE id = ?', [userId]);
  const earned = await all('SELECT badge_key, earned_at FROM badges_earned WHERE user_id = ? ORDER BY earned_at DESC', [userId]);
  const level = Math.floor(u.xp / 250) + 1;
  const activeStreak = u.last_active_date && (u.last_active_date === today() || u.last_active_date === new Date(Date.now() - 86400000).toISOString().slice(0, 10)) ? u.streak : 0;
  const milestones = [100, 500, 1000, 2000, 5000];
  return {
    xp: u.xp, level, nextLevelXp: level * 250, streak: activeStreak, bestStreak: u.best_streak,
    badges: earned.map((b) => ({ key: b.badge_key, earnedAt: b.earned_at, ...BADGES[b.badge_key] })),
    allBadges: Object.entries(BADGES).map(([key, b]) => ({ key, ...b, earned: earned.some((e) => e.badge_key === key) })),
    nextMilestone: milestones.find((m) => m > u.xp) || null,
    challenges: await weeklyChallenges(userId),
  };
}
