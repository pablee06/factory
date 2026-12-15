import {NextResponse} from 'next/server';
import {db,getKeys,requireAuth} from '@/lib/server';

type SceneJob = {
  index:number; prompt:string; provider:'Agnes AI'|'BigModel';
  id:string; status:'processing'|'completed'|'failed'; url?:string; error?:string;
};

function scenePrompt(scene:any,index:number,title:string,hook:string){
  return [
    `Create scene ${index+1} for a vertical 9:16 social video.`,
    `Topic: ${title}. Core idea: ${hook}.`,
    `Scene visual: ${scene.visual||scene.prompt||''}.`,
    `Direction: ${scene.prompt||''}.`,
    'Cinematic realistic visuals, coherent subject and style, clear composition, no text, no subtitles, no logos, no watermark.'
  ].join('\n');
}

async function startAgnes(apiKey:string,prompt:string){
  const r=await fetch('https://apihub.agnes-ai.com/v1/videos',{
    method:'POST',headers:{Authorization:`Bearer ${apiKey}`,'Content-Type':'application/json'},
    body:JSON.stringify({model:'agnes-video-v2.0',prompt,width:768,height:1360,num_frames:121,frame_rate:24}),
    signal:AbortSignal.timeout(60000)
  });
  const j=await r.json();
  if(!r.ok)throw new Error(j.error?.message||j.message||`Agnes AI Fehler (${r.status})`);
  const id=j.video_id||j.id;
  if(!id)throw new Error('Agnes AI hat keine Video-ID zurückgegeben.');
  return id as string;
}
async function startBigModel(apiKey:string,prompt:string){
  const r=await fetch('https://open.bigmodel.cn/api/paas/v4/videos/generations',{
    method:'POST',headers:{Authorization:`Bearer ${apiKey}`,'Content-Type':'application/json'},
    body:JSON.stringify({model:'cogvideox-flash',prompt,size:'720x1280',fps:30}),
    signal:AbortSignal.timeout(60000)
  });
  const j=await r.json();
  if(!r.ok)throw new Error(j.error?.message||j.message||`BigModel Fehler (${r.status})`);
  if(!j.id)throw new Error('BigModel hat keine Task-ID zurückgegeben.');
  return j.id as string;
}

export async function POST(_req:Request,{params}:{params:{id:string}}){
  try{
    await requireAuth();
    const keys=await getKeys();
    if(!keys.AGNES_API_KEY&&!keys.BIGMODEL_API_KEY)throw new Error('Bitte mindestens Agnes AI oder BigModel API-Key unter API & Setup eintragen.');
    const client=db();
    const {data:p,error}=await client.from('productions').select('*').eq('id',params.id).single();
    if(error||!p)throw new Error('Produktion nicht gefunden.');
    if(['video_generating','clips_ready','ready_for_review','approved','published'].includes(p.status))return NextResponse.json({ok:true,status:p.status,message:'Für diese Produktion wurde bereits eine Videogenerierung gestartet.'});
    const scenes=Array.isArray(p.script?.scenes)?p.script.scenes:[];
    if(!scenes.length)throw new Error('Skript enthält keine Szenen.');
    if(scenes.length>12)throw new Error('Maximal 12 Szenen pro Produktion sind erlaubt.');
    const jobs:SceneJob[]=[];
    for(let i=0;i<scenes.length;i++){
      const prompt=scenePrompt(scenes[i],i,p.title,p.script?.hook||'');
      let provider:'Agnes AI'|'BigModel'=keys.AGNES_API_KEY?'Agnes AI':'BigModel';
      let id='';
      try{
        try{
          if(provider==='Agnes AI')id=await startAgnes(keys.AGNES_API_KEY!,prompt);
          else id=await startBigModel(keys.BIGMODEL_API_KEY!,prompt);
        }catch(primaryError){
          // BigModel is the free fallback. Do not retry an already accepted job.
          if(provider!=='Agnes AI'||!keys.BIGMODEL_API_KEY)throw primaryError;
          provider='BigModel';
          id=await startBigModel(keys.BIGMODEL_API_KEY,prompt);
        }
        jobs.push({index:i,prompt,provider,id,status:'processing'});
      }catch(sceneError){
        jobs.push({index:i,prompt,provider,id:'',status:'failed',error:sceneError instanceof Error?sceneError.message:'Szenenstart fehlgeschlagen'});
      }
    }
    const renderData={workflow:'multi-scene-v1',jobs,started_at:new Date().toISOString()};
    const initialStatus=jobs.some(j=>j.status==='processing')?'video_generating':jobs.every(j=>j.status==='failed')?'failed':'clips_ready';
    const {error:updateError}=await client.from('productions').update({status:initialStatus,agnes_video_id:null,render_data:renderData,video_url:null}).eq('id',params.id);
    if(updateError)throw updateError;
    return NextResponse.json({ok:true,status:initialStatus,jobs:jobs.length,message:`${jobs.filter(j=>j.status==='processing').length} von ${jobs.length} Szenen wurden gestartet. Die Anbieter arbeiten asynchron; prüfe später den Status.`});
  }catch(e){return NextResponse.json({error:e instanceof Error?e.message:'Fehler'},{status:400});}
}
