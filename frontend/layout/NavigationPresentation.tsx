import {createContext,createRef,useContext,useImperativeHandle,useState,type ReactNode} from 'react';

interface NavigationView {
    active:string;
    chat:boolean;
    simulator:boolean;
    reviewCount:number;
    unseenCount:number;
}
const initial:NavigationView={active:'dashboard',chat:true,simulator:true,reviewCount:0,unseenCount:0};
const NavigationContext=createContext(initial);
export const navigationDisplay=createRef<{update(values:Partial<NavigationView>):void}>();

export function NavigationProvider({children}:{children:ReactNode}) {
    const [model,setModel]=useState(initial);
    useImperativeHandle(navigationDisplay,()=>({update(values) {
        setModel(previous=>({...previous,...values}));
    }}),[]);
    return <NavigationContext.Provider value={model}>{children}</NavigationContext.Provider>;
}

export function useNavigationView() {
    return useContext(NavigationContext);
}

export function routePresentation(view:string,model:NavigationView) {
    const hidden=(view==='chat' && !model.chat) || (view==='simulator' && !model.simulator);
    const active=view===model.active;
    const alert=view==='autopilot' && !active && model.unseenCount>0;
    const tooltip=view!=='autopilot' ? '' : alert ? window.i18n.tp('nav_pilot_new_reviews',{count:model.unseenCount})
        : model.reviewCount>0 ? window.i18n.tp('nav_pilot_reviews',{count:model.reviewCount}) : '';
    return {active,hidden,alert,tooltip,buttonTitle:tooltip ? window.i18n.t('nav_autopilot')+' ('+tooltip+')' : undefined};
}
