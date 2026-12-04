interface ActiveControls {
    setFast(active:boolean):void;
    accelerate():void;
    defer(callback:()=>void, delay:number):void;
    debounce(refresh:()=>Promise<void>):Promise<void>;
}

export class ApplicationActivityState {
    private ready = false;
    private readonly listeners = new Set<()=>void>();
    controls: ActiveControls | null = null;
    snapshot = () => this.ready;
    subscribe = (listener:()=>void) => {
        this.listeners.add(listener);
        return () => {this.listeners.delete(listener);};
    };
    start() {
        if (this.ready) return;
        this.ready = true;
        this.listeners.forEach(listener => listener());
    }
}
