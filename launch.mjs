import cluster from 'node:cluster';
import {availableParallelism} from 'node:os';
import {log,production} from './runtime.mjs';
const count=Number(process.env.WORKERS||(production?Math.min(2,availableParallelism()):1));
if(!Number.isInteger(count)||count<1||count>8)throw Error('WORKERS must be 1–8');
if(cluster.isWorker||count===1){
 await import('./server.mjs');
}else{
 let stopping=false,failures=[];
 const spawn=()=>{if(!stopping)cluster.fork()};
 function stop(){
  if(stopping)return;stopping=true;
  for(const w of Object.values(cluster.workers))w.process.kill('SIGTERM');
  setTimeout(()=>{for(const w of Object.values(cluster.workers))w.process.kill('SIGKILL')},12000).unref();
 }
 for(const name of ['SIGINT','SIGTERM'])process.on(name,stop);
 cluster.on('listening',worker=>{
  log('ready',{worker:worker.id});
  if(Object.keys(cluster.workers).length<count)spawn();
 });
 cluster.on('exit',(w,code,signal)=>{
  if(stopping)return;
  log('worker_exit',{worker:w.id,code,signal});
  failures=failures.filter(x=>Date.now()-x<60000);failures.push(Date.now());
  if(failures.length>5){process.exitCode=1;stop()}
  else setTimeout(()=>{if(Object.keys(cluster.workers).length<count)spawn()},900);
 });
 spawn();
}
