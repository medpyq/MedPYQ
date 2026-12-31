import test from 'node:test';
import assert from 'node:assert/strict';
import {heroMentorMessage,givenName} from './hero-mentor.mjs';
const at=(hour,day=1)=>new Date(2026,11,day,hour);
const user={signedIn:true,name:'Pankaj Kumar'};
test('guests never receive account-specific messages',()=>{
 assert.equal(heroMentorMessage({signedIn:false, name:'Pankaj',due:5,latestResult:'wrong'},at(9)),'Your greatest rival is who you were yesterday.');
});
test('due questions take priority over streak and invite a manageable review',()=>{
 assert.match(heroMentorMessage({...user,due:1,streak:9},at(10)),/One saved question missed you, Pankaj/);
 assert.match(heroMentorMessage({...user,due:12},at(10)),/Start with a few/);
});
test('recent answers get supportive immediate feedback',()=>{
 assert.match(heroMentorMessage({...user,due:3,latestResult:'wrong'},at(10)),/Missed that one, Pankaj/);
 assert.match(heroMentorMessage({...user,latestResult:'correct'},at(10)),/Nice one, Pankaj/);
});
test('late night prioritises rest rather than pressure',()=>{
 assert.match(heroMentorMessage({...user,due:20,latestResult:'wrong'},at(23)),/rest/i);
 assert.match(heroMentorMessage(user,at(3)),/rest/i);
});
test('streak and mistake encouragement use available data only',()=>{
 assert.match(heroMentorMessage({...user,streak:4},at(15)),/Mastery takes repetition/);
 assert.match(heroMentorMessage({...user,wrong:2,streak:4},at(15)),/rematch/);
 assert.match(heroMentorMessage(user,at(15)),/another round/);
});
test('time of day and name handling never expose email or malformed strings',()=>{
 assert.match(heroMentorMessage(user,at(8)),/Good morning, Pankaj/);
 assert.match(heroMentorMessage(user,at(19)),/Good evening, Pankaj/);
 assert.equal(givenName('student@example.com'),'');
 assert.equal(givenName('<script>'),'');
 assert.equal(givenName(' Pankaj Kumar '),'Pankaj');
 assert.equal(givenName('आरव कुमार'),'आरव');
});
