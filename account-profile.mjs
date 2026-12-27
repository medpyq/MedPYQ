// Private user-owned contact and study profile. Never store permissions or payment records here.
export const COUNTRIES=Object.freeze(["India","United States","United Kingdom","Canada","Australia","Nepal","Bangladesh","UAE","Saudi Arabia","Afghanistan","Argentina","Belgium","Brazil","China","Denmark","Egypt","France","Germany","Indonesia","Italy","Japan","Malaysia","Mexico","Netherlands","New Zealand","Nigeria","Philippines","Russia","Singapore","South Africa","South Korea","Spain","Sri Lanka","Sweden","Switzerland","Thailand","Turkey","Ukraine","Vietnam"]);
export const STUDY_STAGES=Object.freeze(["MBBS student","Intern","Graduate","Postgraduate","Practising doctor","Other"]);
export const EXAMS=Object.freeze(["NEET-PG","INICET","FMGE","UPSC-CMS"]);
const clean=(value,max)=>typeof value==='string'?value.trim().slice(0,max):'';
export const accountDetailsPath=uid=>'users/'+uid+'/profile/accountDetails';
export function normalizeAccountDetails(value={},user={}){
 const v=value&&typeof value==='object'?value:{};
 const country=clean(v.country,80),stage=clean(v.stage,60),targetExam=clean(v.targetExam,30);
 return {fullName:clean(v.fullName,120)||clean(user?.displayName,120),phone:clean(v.phone,32)||clean(user?.phoneNumber,32),
  city:clean(v.city,100),country:COUNTRIES.includes(country)?country:'',
  institution:clean(v.institution,120),stage:STUDY_STAGES.includes(stage)?stage:'',targetExam:EXAMS.includes(targetExam)?targetExam:''};
}
export function validProfilePhone(phone){
 const digits=phone.replace(/\D/g,'');
 return /^[+0-9 ()-]{7,32}$/.test(phone)&&digits.length>=7&&digits.length<=15;
}
export function checkoutContact(value){
 const v=normalizeAccountDetails(value);
 return {fullName:v.fullName,phone:v.phone,city:v.city,country:v.country};
}
export function fillOptions(select,values,placeholder){
 select.replaceChildren(new Option(placeholder,''));
 for(const value of values)select.append(new Option(value,value));
}
