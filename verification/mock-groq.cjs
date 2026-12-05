const fs=require('node:fs'),assert=require('node:assert/strict');
global.fetch=async(url,request)=>{
  fs.appendFileSync('../calls','1');
  const data=JSON.parse(JSON.parse(request.body).messages[1].content);
  assert.equal(data.test,'checks/invoice.test.js');
  assert.equal(data.source,'lib/billing/amount.js');
  assert.match(data.failure,/Received: "17"/);
  assert.match(data.diff,/return "17"/);
  assert(!JSON.stringify(data).includes('UNRELATED_SENTINEL'));
  let edit={before:'return "17";',after:'return 17;'};
  if(process.env.SCENARIO==='bad') edit.after='return 99;';
  if(process.env.SCENARIO==='path') edit.file='../unrelated.js';
  return {ok:true,json:async()=>({choices:[{message:{content:JSON.stringify({diagnosis:'Mock numeric repair',edit})}}]})};
};
