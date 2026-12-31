// Local-only mentor. No storage, analytics or network access.
export const GUEST_WELCOME = "Practise previous-year questions, learn from your mistakes and revise for NEET PG, INI-CET, FMGE and UPSC CMS.";
export function givenName(value){
 const name=typeof value==='string'?value.trim().split(/\s+/)[0]:'';
 return /^[\p{L}\p{M}][\p{L}\p{M}'’-]{0,23}$/u.test(name)?name:'';
}
const pools = {
  "rest": [
    "Even the disciplined need rest. Tomorrow is another chance.",
    "Late night{name}? Rest is part of the strategy.",
    "Time to recharge. Your questions will be here tomorrow.",
    "Your brain is off duty{name}. Let it recover.",
    "The strongest move tonight might be closing this tab.",
    "Put the sword down for tonight. Recovery is training too.",
    "Sleep is not surrender{name}. You are preparing for tomorrow.",
    "Your neurons deserve a night shift break.",
    "Even a future doctor needs sleep.",
    "Rest well{name}. A fresh mind is a better opponent.",
    "Tonight, the mission is recovery. The QBank can wait.",
    "Discipline also means knowing when to stop."
  ],
  "wrong": [
    "Missed that one{name}? Good. Now make it unforgettable.",
    "That question won round one. Study the explanation; win the rematch.",
    "One mistake closer to mastery{name}. Make it count.",
    "That distractor is looking rather pleased with itself. Let's fix that.",
    "The question landed a punch. Your next move is to learn why.",
    "Wrong answer, useful lesson{name}. Don't waste it.",
    "Your ego can sit this one out. Understand the concept.",
    "Plot twist: the option you dismissed had the answer.",
    "That MCQ just exposed a blind spot. Better here than in the exam.",
    "Not your finest answer{name}. It can become your finest lesson.",
    "The trick worked once. Let's not give it a sequel.",
    "Take the lesson, not the defeat. You've got another chance.",
    "No drama. Read why your choice failed and why the right one works.",
    "The comeback begins with understanding, not guessing again.",
    "Well, that was educationally rude. Let's turn it into a memory."
  ],
  "correct": [
    "Nice one{name}. Now make that knowledge stick.",
    "Well played. Keep sharpening the fundamentals.",
    "You got that one. Let tomorrow’s you remember it.",
    "Look at you{name}! That was a clean hit.",
    "The distractors tried. You did not fall for them.",
    "One more concept in your corner. Keep going.",
    "Beautiful. A correct answer with reasoning is a real win.",
    "That MCQ met its match{name}. Celebrate, then consolidate.",
    "Okay, doctor-in-training. That's the energy.",
    "That was sharp{name}. Explain it to yourself once more.",
    "A tiny victory, a stronger foundation. Nicely done.",
    "Good work. Can you recall the reasoning without looking?",
    "Give yourself credit{name}. Progress deserves recognition.",
    "The QBank respects that move. Next challenge when you're ready.",
    "Accuracy earned, confidence rising. Keep it grounded."
  ],
  "one": [
    "One saved question missed you{name}. Ready for a rematch?",
    "One question is waiting. Quite a dramatic little reunion.",
    "One due question{name}. Five minutes of focus beats another delay.",
    "Your last due question is making itself comfortable. Say hello.",
    "Just one recall waiting. Give it a proper farewell.",
    "The lone question wants a rematch{name}. Make it count.",
    "One tiny task. A perfectly good place to start.",
    "One saved question, one chance to sharpen your memory.",
    "Your recall list has a solo performer today. Ready to answer?",
    "One question is all that's due{name}. Let's see what stuck.",
    "That single question has waited long enough. Time to meet again.",
    "One review. Understand it, recall it, move on."
  ],
  "few": [
    "Your {due} saved questions missed you{name}. Ready for a rematch?",
    "{due} old rivals are waiting. Show them what you remember.",
    "Your recall list has {due} guests{name}. Don't leave them unattended.",
    "{due} questions due. Your memory has a small meeting today.",
    "The bookmarks are staging a reunion. {due} are due for recall.",
    "{due} reviews{name}. No need for a perfect plan; start with one.",
    "Your saved questions formed a little queue. There are {due} waiting.",
    "{due} due questions. Pick one, recall the answer, then check.",
    "Plot twist: those {due} bookmarks want your attention again.",
    "{due} concepts to revisit{name}. Make them harder to forget.",
    "Looks like your past self left you {due} little challenges.",
    "The recall round is open{name}. {due} questions are waiting.",
    "Your memory deserves a tune-up. Start with the {due} due questions.",
    "{due} tiny rematches, one at a time. You've got this.",
    "The QBank remembers your bookmarks{name}. Can you remember their answers?"
  ],
  "many": [
    "{due} questions are due{name}. Start with a few.",
    "Your recall list has {due} residents. Let's tackle one small batch.",
    "{due} reviews awaiting you{name}. Don't fight the whole army at once.",
    "Your bookmarks have started a small township. Begin with five.",
    "{due} due. Big queue, simple strategy: review the first few.",
    "The recall mountain looks tall{name}. Climb one step at a time.",
    "{due} saved questions are due. Trade overwhelm for a manageable set.",
    "Your past self left quite a challenge. {due} reviews; one at a time.",
    "The queue is impressive{name}. Now give the first few your attention.",
    "{due} due questions. Quality recall beats frantic clicking.",
    "Your recall list isn't a verdict. It's a roadmap. Begin with a few.",
    "Don't let {due} turn into background noise{name}. Schedule a small batch.",
    "Big numbers make excellent distractions. Focus on the next question.",
    "The bookmarks brought reinforcements. Take a small group first.",
    "{due} due{name}. You don't need to finish everything in one sitting."
  ],
  "mistakes": [
    "Those tricky questions deserve a rematch{name}.",
    "Make yesterday’s mistakes tomorrow’s strengths.",
    "Your incorrect list is a private training arena. Use it.",
    "Those distractors got their moment. Learn their tricks.",
    "Your mistakes are not trophies{name}. They're instructions.",
    "Don't just collect errors. Find the misconception behind one.",
    "Wrong questions are the best rivals: they show you what to train.",
    "The toughest concepts know where to find you. Revisit one.",
    "An error reviewed beats an easy question repeated endlessly.",
    "Give an old wrong answer a comeback story{name}.",
    "Your mistakes left clues. Follow them to the concept.",
    "No need to admire the incorrect list. Make one item less mysterious.",
    "Some of those options fooled you. Next time, make them work harder.",
    "Face the topic you avoid{name}. Start with a single question.",
    "Improve the reasoning, not just the score."
  ],
  "streakHigh": [
    "{streak} days showing up{name}? Discipline is becoming a habit.",
    "Look at you returning for {streak} days. That's consistency.",
    "{streak} days of showing up. Turn that habit into solid recall.",
    "The streak is looking good{name}. Make today's questions count too.",
    "{streak} days back at MedPYQ. Quiet consistency deserves applause.",
    "That {streak}-day streak has character. Focus on learning, not the badge.",
    "A little respect for that consistency{name}. Keep building.",
    "The streak is cute. The knowledge you build is the real prize.",
    "{streak} days. You're making returning to practice familiar.",
    "Well played{name}. Keep a steady pace, with room for rest.",
    "Consistency is your quiet advantage. Keep it useful.",
    "That badge says you've shown up. What will you learn today?",
    "{streak} days of returning. A strong routine starts like this.",
    "You're building momentum{name}. Protect it with realistic goals.",
    "Look at that streak. Now give one concept your full attention."
  ],
  "streak": [
    "Back again{name}? Good. Mastery takes repetition.",
    "{streak} days of showing up. Love that start.",
    "Well, well{name}. The QBank has a returning visitor.",
    "Day {streak}. Make today more than a check-in.",
    "The return is what matters. Give a few questions real attention.",
    "{streak} days{name}. Small habits are powerful when repeated.",
    "You're back! Let's make this round worth it.",
    "Not a legend yet, but the routine has potential.",
    "Look who returned. Your next question is waiting.",
    "Consistency in the making. One thoughtful session at a time.",
    "Your {streak}-day streak is a start{name}. Build something on it.",
    "The first few days are the foundation. Keep it steady.",
    "Back for another round? Excellent choice.",
    "You're showing up{name}. Now show the concept who is boss.",
    "A good beginning deserves a good next step."
  ],
  "morning": [
    "Good morning{name}. One question better than yesterday?",
    "Morning{name}. Before the scroll begins, how about one PYQ?",
    "New day, fresh mind. Make the first question count.",
    "Rise and revise{name}. Your neurons are ready for a warm-up.",
    "Your future self sent a memo: start with one useful question.",
    "Morning{name}. The perfect plan can wait. A real start cannot.",
    "The syllabus won't revise itself. Fortunately, you have a QBank.",
    "One small win before the day gets busy. You've got this.",
    "Good morning. Let recall, not autopilot, lead the way.",
    "Don't negotiate with the first question{name}. Just attempt it.",
    "Another day, another chance to sharpen your clinical reasoning.",
    "Start calmly, think clearly, practise deliberately.",
    "Today’s mission{name}: understand one thing better.",
    "Breakfast for your brain? A few thoughtful PYQs.",
    "Good morning{name}. A worthy rival awaits in the QBank."
  ],
  "afternoon": [
    "Ready for another round{name}? Make this one count.",
    "Afternoon slump? Try one question and see how you feel.",
    "Your QBank has been very patient. Give it a little attention.",
    "Less planning the session, more answering the first MCQ.",
    "Come on{name}. One focused question is a better start than another scroll.",
    "Your future self likes action more than elaborate timetables.",
    "Time for a clinical plot twist: test what you actually remember.",
    "The syllabus and excuses are both long. Start small.",
    "Half the day is gone; a fresh round is still possible{name}.",
    "Take a break if you need one. Then pick a worthy question.",
    "Let's see whether that well-highlighted concept can survive a PYQ.",
    "Your brain has room for a useful challenge{name}. Choose one.",
    "Try the question before checking the explanation. Trust your reasoning.",
    "The QBank is not a museum. You're allowed to touch the questions.",
    "One deliberate round{name}. No heroic marathon required."
  ],
  "evening": [
    "Good evening{name}. A little progress is still progress.",
    "Evening{name}. A few thoughtful reviews can round off the day.",
    "The day was long. Your session doesn't have to be.",
    "One last useful concept before you wind down?",
    "Good evening. Recall something you want to keep.",
    "Your QBank has an evening slot open{name}. Take a short round.",
    "No need to rescue the entire day. Just make the next question useful.",
    "The best finale is understanding, not another hundred clicks.",
    "Evening{name}. Review gently, then get some proper rest.",
    "Give an old concept a rematch before calling it a day.",
    "Your future self appreciates a small, sensible review.",
    "Slow down and reason through one good question{name}.",
    "One honest attempt beats a rushed stack of answers.",
    "Finish with clarity, not exhaustion.",
    "Evening{name}. A calm review is a win in itself."
  ]
};
const count=n=>Number.isFinite(n)&&n>=0?Math.floor(n):null;
// Local calendar day, so refreshing the homepage does not cause flicker.
const choice=(items,date)=>{
 const day=Math.floor(Date.UTC(date.getFullYear(),date.getMonth(),date.getDate())/86400000);
 return items[((day%items.length)+items.length)%items.length];
};
export function heroMentorMessage(state={},date=new Date()){
 if(!state.signedIn)return GUEST_WELCOME;
 const name=givenName(state.name),hour=date.getHours(),due=count(state.due),streak=count(state.streak),wrong=count(state.wrong);
 const context=hour>=23||hour<5?'rest'
 :state.latestResult==='wrong'?'wrong'
 :state.latestResult==='correct'?'correct'
 :due===1?'one'
 :due>1&&due<10?'few'
 :due>=10?'many'
 :wrong>0?'mistakes'
 :streak>=7?'streakHigh'
 :streak>=2?'streak'
 :hour<12?'morning':hour<17?'afternoon':'evening';
 return choice(pools[context],date).replaceAll('{name}',name?', '+name:'').replaceAll('{due}',String(due??'')).replaceAll('{streak}',String(streak??''));
}
