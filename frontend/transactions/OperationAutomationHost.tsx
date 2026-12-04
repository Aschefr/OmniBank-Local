import {useImperativeHandle,useLayoutEffect,useRef,useState,type Ref} from 'react';
import {OperationAutomations,type OperationAutomationProps} from './OperationAutomations';
import {automationDialog,operationAutomationServices,type AutomationDialog,type AutomationServices} from './operationAutomationServices';

export function OperationAutomationHost({control=automationDialog,services=operationAutomationServices}:{
    control?:Ref<AutomationDialog>;
    services?:AutomationServices;
}) {
    const generation=useRef(0);
    const [session,setSession]=useState<{id:number;config:OperationAutomationProps['config']}>();
    function close() {
        generation.current++;
        setSession(undefined);
    }
    useLayoutEffect(()=>()=>{generation.current++;},[]);
    useImperativeHandle(control,()=>({
        close,
        async open() {
            const id=++generation.current;
            setSession(undefined);
            const config=await services.load();
            if (id===generation.current) setSession({id,config});
        },
    }),[services]);
    if (!session) return null;
    return <OperationAutomations key={session.id} {...services} config={session.config}
        close={()=>{if (session.id===generation.current) close();}}/>;
}
