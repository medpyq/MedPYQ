// Public question numbers and persistent reference keys are separate.
export const legacyJanuaryId = id => {
  const m=/^FMGE2026-JAN-Q(\d+)$/i.exec(String(id||''));
  if(!m) return null;
  const number=Number(m[1]);
  return Number.isSafeInteger(number)&&number>0?'F'+number:null;
};
export const canonicalQuestionId = (id,exam,year) =>
  String(exam||'').toLowerCase()==='fmge'&&year==='2026 January' ? (legacyJanuaryId(id)||String(id||'')) : String(id||'');
export const questionRefId = (record,fallback='') => {
  const id=String(record?.q||fallback);
  const old=record?.legacy_qid;
  return typeof old==='string'&&record?.year_paper==='2026 January'&&legacyJanuaryId(old)===id?old:id;
};
export const displayQuestionId = record => canonicalQuestionId(record?.q||record?.uid,record?.examKey||record?.exam,record?.year_paper);
export const matchesQuestionId = (record,id) => !!record && [record.q,questionRefId(record),displayQuestionId(record)].some(x=>String(x||'').toUpperCase()===String(id||'').toUpperCase());
export function planFmgeIdMigration(current) {
  if(current!==null&&(!current||typeof current!=='object'||Array.isArray(current)))throw Error('Invalid FMGE bank.');
  const next=JSON.parse(JSON.stringify(current||{})), migrations=[],seen=new Map();
  for(const [subject,bank] of Object.entries(next)){
    if(!bank||typeof bank!=='object')continue;
    for(const [key,q] of Object.entries(bank)){
      if(!q||typeof q.q!=='string'||typeof q.stem!=='string'||!Array.isArray(q.options))continue;
      const old=q.q, target=legacyJanuaryId(old);
      if(target&&q.year_paper!=='2026 January')throw Error('Unexpected paper for '+old+'. No changes made.');
      const canonical=target||old.toUpperCase();
      const previous=seen.get(canonical)||[];
      // A canonical record with no verified legacy reference may be unrelated.
      const isOld=!!target, ref=target?old:questionRefId(q);
      if(previous.some(x=>x.subject===subject))throw Error('Duplicate ID in '+subject+': '+canonical+'. Resolve before renumbering.');
      if(previous.some(x=>(x.isOld||isOld||x.ref!==canonical||ref!==canonical)&&x.ref!==ref))throw Error('ID collision: '+canonical+'. No changes made.');
      previous.push({subject,ref,isOld});seen.set(canonical,previous);
      if(target){if(q.legacy_qid&&q.legacy_qid!==old)throw Error('Conflicting legacy reference for '+old);q.q=target;q.legacy_qid=old;migrations.push({subject,key,from:old,to:target});}
    }
  }
  return {next,migrations,unique:new Set(migrations.map(x=>x.to)).size};
}
