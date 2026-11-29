const fs = require('node:fs');
const [deviceFile, mode, output] = process.argv.slice(2);
const dc = JSON.parse(fs.readFileSync(deviceFile, 'utf8'));
const device = dc['android-1'];
if (!/^device-[a-f0-9]{16}$/i.test(device || '')) throw new Error('Expected a fresh app device fingerprint');
const origin = 'http://172.17.40.29:8080';
const capture = [];
async function api(method, path, body) {
  const response = await fetch(origin + path, {
    method, headers: {'X-Device-Id': device, 'Content-Type': 'application/json'},
    body: body && JSON.stringify(body), signal: AbortSignal.timeout(10000)
  });
  const data = await response.json();
  capture.push({method,path,status:response.status,requestId:response.headers.get('x-request-id'),
    result:Object.fromEntries(['version','skills','incomeGoalPerMonth','hoursPerWeek','reach','total','gap','target','purposes','code']
      .filter(key => data[key] !== undefined).map(key => [key,data[key]]))});
  return {data,status:response.status};
}
(async () => {
  if (mode==='skill') {
    const old = await api('GET', '/v1/me/profile');
    if (old.status !== 404 || old.data.code !== 'NOT_FOUND') throw new Error('Refusing to seed an existing profile');
    const notice= await api('GET', '/v1/privacy/notice');
    const consent=await api('POST','/v1/me/consents',
      {noticeVersion:notice.data.version,ageConfirmed:true,purposes:{core:true,ai:true}});
    if (consent.status!==201&&consent.status!==200) throw new Error('Consent update failed');
  } else {
    const old = await api('GET','/v1/me/profile');
    if (old.status!==200 || !old.data.skills?.includes('ทำอาหาร')) throw new Error('Expected the test profile');
  }
  const skills=(mode==='skill'||mode==='wide')?['ทำอาหาร','ทำขนม/เบเกอรี่']:['ทำอาหาร'];
  const updated=await api('PUT','/v1/me/profile',{skills,hoursPerWeek:mode==='wide'?'10-20':'ไม่เกิน 10',incomeGoalPerMonth:5000});
  if (updated.status!==200) throw new Error('Profile fixture update failed');
  await api('GET','/v1/plans/goal?target=5000');
  fs.writeFileSync(output,JSON.stringify({server:origin,device:'android-1',mode,capture},null,2)+'\n');
  console.log('Seeded the isolated APP profile in mode',mode);
})().catch(error=>{console.error(error.message);process.exitCode=1});
