import {NextResponse} from 'next/server';
import {db,getKeys,requireAuth} from '@/lib/server';

async function pollAgnes(apiKey:string,id:string){
  const u=new URL('https://apihub.agnes-ai.com/agnesapi');
  u.searchParams.set('video_id',id);u.searchParams.set('model_name','agnes-video-v2.0');
  const r=await fetch(u,{headers:{Authorization:`Bearer ${apiKey}`},signal:AbortSignal.timeout(30000)});
  const j=await r.json();if(!r.ok)throw new Error(j.error?.message||j.message||`Agnes Statusfehler (${r.status})`);
  const status=String(j.status||'').toLowerCase();
  if(['completed','complete','succeeded','success','done'].includes(status))return {status:'completed' as const,url:j.url||j.video_url};
  if(['failed','error','cancelled'].includes(status))return {status:'failed' as const,error:j.error||'Agnes AI konnte die Szene nicht erstellen.'};
  return {status:'processing' as const,progress:j.progress??null};
}
async function pollBigModel(apiKey:string,id:string){
  const r=await fetch(`https://open.bigmodel.cn/api/paas/v4/async-result/${encodeURIComponent(id)}`,{headers:{Authorization:`Bearer ${apiKey}`},signal:AbortSignal.timeout(30000)});
  const j=await r.json();if(!r.ok)throw new Error(j.error?.message||j.message||`BigModel Statusfehler (${r.status})`);
  const status=String(j.task_status||'').toUpperCase();
  if(status==='SUCCESS')return {status:'completed' as const,url:j.video_result?.[0]?.url};
  if(status==='FAIL'||status==='FAILED')return {status:'failed' as const,error:j.error||'BigModel konnte die Szene nicht erstellen.'};
  return {status:'processing' as const};
}
export async function GET(_r:Request,{params}:{params:{id:string}}){
  try{
    await requireAuth();const keys=await getKeys();const client=db();
    const {data:p,error}=await client.from('productions').select('*').eq('id',params.id).single();
    if(error||!p)throw new Error('Produktion nicht gefunden.');
    const data=p.render_data||{};
    if(data.workflow==='multi-scene-v1'&&Array.isArray(data.jobs)){
      const jobs=[...data.jobs];
      for(let i=0;i<jobs.length;i++){
        const job=jobs[i];if(job.status!=='processing')continue;
        try{
          const result=job.provider==='Agnes AI'
            ?await pollAgnes(keys.AGNES_API_KEY||'',job.id)
            :await pollBigModel(keys.BIGMODEL_API_KEY||'',job.id);
          jobs[i]={...job,...result};
          if(result.status==='completed'&&!result.url)jobs[i]={...jobs[i],status:'failed',error:'Anbieter meldet Erfolg, aber keine Video-URL.'};
        }catch(e){jobs[i]={...job,last_error:e instanceof Error?e.message:'Statusabfrage fehlgeschlagen'};}
      }
      const completed=jobs.filter((j:any)=>j.status==='completed').length;
      const failed=jobs.filter((j:any)=>j.status==='failed').length;
      const allDone=completed+failed===jobs.length;
      const nextStatus=allDone&&failed===0?'clips_ready':allDone?'failed':'video_generating';
      const nextData={...data,jobs,last_checked_at:new Date().toISOString()};
      const {error:updateError}=await client.from('productions').update({status:nextStatus,render_data:nextData}).eq('id',params.id);
      if(updateError)throw updateError;
      return NextResponse.json({status:nextStatus,jobs:jobs.map((j:any)=>({index:j.index,provider:j.provider,status:j.status,url:j.url,error:j.error||j.last_error})),completed,total:jobs.length,message:nextStatus==='clips_ready'?'Alle Szenenclips sind fertig. Der finale Videoschnitt ist der nächste Schritt.':nextStatus==='failed'?'Mindestens eine Szene ist fehlgeschlagen.':'Szenen werden noch generiert.'});
    }
    // Backward compatibility for projects created by the previous single-clip version.
    if(p.status==='video_generating'&&p.agnes_video_id){
      if(!keys.AGNES_API_KEY)throw new Error('Agnes AI API-Key fehlt.');
      const result=await pollAgnes(keys.AGNES_API_KEY,p.agnes_video_id);
      if(result.status==='completed'&&result.url){
        await client.from('productions').update({status:'ready_for_review',video_url:result.url,render_data:{provider:'Agnes AI',result}}).eq('id',params.id);
        return NextResponse.json({status:'ready_for_review',videoUrl:result.url,message:'Video fertig.'});
      }
      if(result.status==='failed'){await client.from('productions').update({status:'failed'}).eq('id',params.id);return NextResponse.json({status:'failed',error:result.error});}
      return NextResponse.json({status:'video_generating',message:'Video wird generiert.'});
    }
    return NextResponse.json({status:p.status,videoUrl:p.video_url});
  }catch(e){return NextResponse.json({error:e instanceof Error?e.message:'Fehler'},{status:400});}
}
