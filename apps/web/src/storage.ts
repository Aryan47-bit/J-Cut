import Dexie,{type Table} from 'dexie';
import {type Project,validate} from '../../../packages/editor-core';
export interface RecordState {current:Project;past:Project[];future:Project[]}
type FileRow={id:string,file:File}|{id:string,key:string,name:string,type:string};
class Store extends Dexie{
 projects!:Table<RecordState,string>;files!:Table<FileRow,string>;
 constructor(){super('frameflow-1');this.version(1).stores({projects:'current.id',files:'id'})}
}
export const db=new Store();
async function directory(){return (await navigator.storage.getDirectory()).getDirectoryHandle('frameflow-assets-v1',{create:true})}
export async function readFile(id:string){
 const row=await db.files.get(id);if(!row)return;
 if('file' in row)return row;
 const handle=await(await directory()).getFileHandle(row.key);
 return {id,file:new File([await handle.getFile()],row.name,{type:row.type})};
}
export async function save(record:RecordState,expected:number|null,files:{id:string,file:File}[]=[]){
 validate(record.current);
 const commit=async()=>{
 const rows:FileRow[]=[],staged:string[]=[];
 const dir=files.length&&typeof navigator.storage?.getDirectory==='function'&&navigator.locks?await directory():null;
 try{
 for(const {id,file} of files){
 if(!dir){rows.push({id,file});continue}
 const key=crypto.randomUUID();const handle=await dir.getFileHandle(key,{create:true});staged.push(key);
 const stream=await handle.createWritable();await file.stream().pipeTo(stream);
 if((await handle.getFile()).size!==file.size)throw Error('Source copy incomplete. Retry the import.');
 rows.push({id,key,name:file.name,type:file.type});
 }
 await db.transaction('rw',db.projects,db.files,async()=>{
 const previous=await db.projects.get(record.current.id);
 if((previous?.current.revision??null)!==expected)throw Error('Another tab updated this project. Reload to continue.');
 await db.files.bulkAdd(rows);await db.projects.put(record)
 });
 }catch(e){if(dir)await Promise.allSettled(staged.map(key=>dir.removeEntry(key)));throw e}
 };
 if(files.length&&navigator.locks)await navigator.locks.request('frameflow-files',commit);else await commit();
}
export async function reclaim(){
 if(!navigator.locks||!navigator.storage?.getDirectory)return;
 await navigator.locks.request('frameflow-files',async()=>{
 const dir=await directory(),kept=new Set((await db.files.toArray()).flatMap(r=>'key' in r?[r.key]:[]));
 for await(const key of (dir as FileSystemDirectoryHandle & {keys():AsyncIterable<string>}).keys()){
 if(!kept.has(key)&&/^[0-9a-f-]{36}$/.test(key))await dir.removeEntry(key)
 }
 });
}
export async function erase(id:string){
 await db.transaction('rw',db.projects,db.files,async()=>{
 await db.projects.delete(id);
 const referenced=new Set<string>();for(const r of await db.projects.toArray())for(const p of [r.current,...r.past,...r.future])for(const a of p.assets)referenced.add(a.id);
 await db.files.filter(f=>!referenced.has(f.id)).delete();
 });await reclaim()
}

