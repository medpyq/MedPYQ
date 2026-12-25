// Plus grants add advanced study views, never administrative privileges.
export function plusEmailKey(email) {
    const normalized=String(email||'').trim().toLowerCase();
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)||normalized.length>254) throw new Error('Enter a valid email address.');
    // URI encoding plus dots is compatible with Firebase key restrictions.
    return encodeURIComponent(normalized).replace(/\./g,'%2E');
}
export function hasPlusGrant(user,grant) {
    return !!(user?.emailVerified && typeof user.email==='string' && grant?.enabled === true && grant.email === user.email.trim().toLowerCase());
}
export async function readPlusGrant(user,read) {
    if(!user?.emailVerified || !user.email) return false;
    try {return hasPlusGrant(user,await read(plusEmailKey(user.email)));} catch {return false;}
}
export function advancedStudyAllowed({admin=false,pro=false,plus=false}={}) {
    return admin===true || (pro===true && plus===true);
}
