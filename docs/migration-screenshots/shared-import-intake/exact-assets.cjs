const fs=require('node:fs/promises'),path=require('node:path'),{createHash}=require('node:crypto'),assert=require('node:assert/strict');
module.exports=async(context,port)=>{
 const root=path.join(__dirname,port===19041?'bank':port===19042?'intake':'work'), requests={html:0,bundle:0}, hashes={};
 for(const [kind,url,file,contentType] of [['html','/','static/index.html','text/html; charset=utf-8'],['bundle','/static/js/react/omnibank.js','static/js/react/omnibank.js','text/javascript']]){
   const body=await fs.readFile(path.join(root,file));
   hashes[kind]=createHash('sha256').update(body).digest('hex');
   await context.route(u=>u.pathname===url,route=>{requests[kind]++;return route.fulfill({body,contentType});});
 }
 return {hashes,requests,verify(reloaded=false){const min=reloaded?2:1;assert(requests.html>=min && requests.bundle>=min,JSON.stringify(requests));}};
};
