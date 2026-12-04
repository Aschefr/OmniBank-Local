type StartupSnapshot = {revealed:boolean; notesPending:boolean};

export class StartupState {
    private data:StartupSnapshot = {revealed:false,notesPending:false};
    private listeners=new Set<()=>void>();
    started=false;
    snapshot=()=>this.data;
    subscribe=(listener:()=>void)=>{
        this.listeners.add(listener);
        return ()=>{this.listeners.delete(listener);};
    };
    reveal=()=>{
        if(!this.data.revealed) this.update({revealed:true});
    };
    requestNotes=()=>this.update({notesPending:true});
    consumeNotes=()=>this.update({notesPending:false});
    private update(patch:Partial<StartupSnapshot>) {
        this.data={...this.data,...patch};
        this.listeners.forEach(listener=>listener());
    }
}
export const startupState=new StartupState();
