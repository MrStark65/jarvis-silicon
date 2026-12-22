import type {Report} from "@/components/ChipWorkspace";

export type Snapshot={
  report:Report;
  selected:number;
  provider:string;
  query:string;
  scope:string;
  research:boolean;
  parents:{report:Report;selected:number}[];
};

const cache=new Map<string,Snapshot>();
const key=(research:boolean)=>research?"jarvis.research.v1":"jarvis.design.v1";
let latest:string|undefined;

export function remember(snapshot:Snapshot){
  latest=key(snapshot.research);
  cache.set(latest,snapshot);
  try {
    sessionStorage.setItem(latest,JSON.stringify(snapshot));
    sessionStorage.setItem("jarvis.latest",latest);
  } catch {
    // Private browsing or quota limits can restrict session storage.
    return false;
  }
  return true;
}

export function restore(studio:boolean,research:boolean){
  try {
    const id=studio?(latest??sessionStorage.getItem("jarvis.latest")):key(research);
    if(id!==key(true)&&id!==key(false))return;
    const saved:Snapshot|undefined=cache.get(id)??JSON.parse(sessionStorage.getItem(id)??"null");
    if(saved?.report?.blocks?.[saved.selected] && saved.report.flow?.length)return saved;
  }catch{
    return undefined;
  }
}

