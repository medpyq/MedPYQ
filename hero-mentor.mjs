// Local-only and context-aware. No storage, analytics or network access.
export function givenName(value){
 const name=typeof value==='string'?value.trim().split(/\s+/)[0]:'';
 return /^[\p{L}\p{M}][\p{L}\p{M}'’-]{0,23}$/u.test(name)?name:'';
}
const choice=(items,date)=>items[(date.getDate()-1)%items.length];
const count=n=>Number.isFinite(n)&&n>=0?Math.floor(n):null;
export function heroMentorMessage(state={},date=new Date()){
 if(!state.signedIn)return 'Your greatest rival is who you were yesterday.';
 const name=givenName(state.name),address=name?', '+name:'',hour=date.getHours(),due=count(state.due),streak=count(state.streak),wrong=count(state.wrong);
 if(hour>=23||hour<5)return choice(['Even the disciplined need rest. Tomorrow is another chance.','Late night'+address+'? Rest is part of the strategy.','Time to recharge. Your questions will be here tomorrow.'],date);
 if(state.latestResult==='wrong')return choice(['Missed that one'+address+'? Good. Now make it unforgettable.','That question got you this time. Ready for a rematch?','One mistake closer to mastery. Make it count.'],date);
 if(state.latestResult==='correct')return choice(['Nice one'+address+'. Now make that knowledge stick.','Well played. Keep sharpening the fundamentals.','You got that one. Let tomorrow’s you remember it.'],date);
 if(due===1)return 'One saved question missed you'+address+'. Ready for a rematch?';
 if(due>1&&due<10)return choice(['Your saved questions missed you'+address+'. Ready for a rematch?','A few old rivals are waiting. Show them what you’ve learned.'],date);
 if(due>=10)return 'Your saved questions are waiting for a rematch. Start with a few.';
 if(wrong>0)return choice(['Those tricky questions deserve a rematch'+address+'.','Make yesterday’s mistakes tomorrow’s strengths.'],date);
 if(streak>=7)return choice(['Back again'+address+'? Discipline is becoming a habit.','Look at you showing up again. Mastery takes repetition.'],date);
 if(streak>=2)return 'Back again'+address+'? Good. Mastery takes repetition.';
 if(hour<12)return 'Good morning'+address+'. One question better than yesterday?';
 if(hour<17)return 'Ready for another round'+address+'? Make this one count.';
 return 'Good evening'+address+'. A little progress is still progress.';
}
