import {createRef,useImperativeHandle,useState,type Ref} from 'react';
import {flushSync} from 'react-dom';
import {createRoot} from 'react-dom/client';
import {PilotShell,type PilotShellProps} from './PilotShell';
import {AutonomyDrawer,type DrawerActions} from './AutonomyDrawer';
import {EngagementSummary} from './EngagementSummary';
import {DecisionFeed,type DecisionFeedProps} from './DecisionFeed';
import {PerformanceCounters,type PilotMetrics} from './PerformanceCounters';
import {ReviewQueue,type ReviewProps} from './ReviewQueue';
import {RulesWorkshop,type WorkshopProps} from './RulesWorkshop';
import type {AutomationProps} from './AutomationSettings';

type Status = AutomationProps['status'];
type PageProps = WorkshopProps & Pick<AutomationProps,'change'> & {
    drawer:DrawerActions;
    feed:DecisionFeedProps;
    review:Omit<ReviewProps,'t'|'items'>;
};
interface PageHandle {
    updateReview(items:ReviewProps['items'],failed?:boolean):void;
    showMission(status:Status):void;
    updateFeed(feed:DecisionFeedProps):void;
    updateCounters(metrics:PilotMetrics|null):void;
    updateAutomations(status:Status):void;
    openSettings():void;
    updateRules(rules:WorkshopProps['rules'],failed?:boolean):void;
}

function PilotPage({actions,initial,handle,reviewRef}:{actions:PilotShellProps['actions'];initial:PageProps;handle:Ref<PageHandle>;reviewRef:PilotShellProps['reviewRef']}) {
    const [feed,updateFeed] = useState(initial.feed);
    const [review,updateReview] = useState<Pick<ReviewProps,'items'|'failed'>>({items:null});
    const [rules,updateRules] = useState<Pick<WorkshopProps,'rules'|'failed'>>({rules:initial.rules});
    const [metrics,updateCounters] = useState<PilotMetrics|null>(null);
    const [status,updateAutomations] = useState<Status>(null);
    const [drawer,setDrawer] = useState(false);
    const [mission,setMission] = useState<{number:number;status:Status}>({number:0,status:null});
    useImperativeHandle(handle,() => ({
        updateFeed,updateCounters,updateAutomations,
        updateReview:(items,failed=false) => updateReview({items,failed}),
        updateRules:(rules,failed=false) => updateRules({rules,failed}),
        openSettings:() => setDrawer(true),
        showMission:status => setMission(previous => ({number:previous.number+1,status:status ?? {}})),
    }),[]);
    const {t}=initial;
    return <PilotShell actions={actions} reviewRef={reviewRef} statement={initial.review.statement} t={t} panels={{
        feed:<DecisionFeed {...feed}/>,
        review:<ReviewQueue {...initial.review} {...review} t={t}/>,
        metrics:<PerformanceCounters data={metrics} t={t}/>,
        rules:<RulesWorkshop {...initial} {...rules}/>,
        drawer:<AutonomyDrawer {...initial.drawer} open={drawer} status={status} close={() => setDrawer(false)} change={initial.change} t={t}/>,
        mission:mission.status && <EngagementSummary key={mission.number} status={mission.status} t={t} close={() => setMission(previous => ({...previous,status:null}))}/>,
    }}/>;
}

export function mountAutopilotPage(container:HTMLElement,actions:PilotShellProps['actions'],initial:PageProps) {
    const root=createRoot(container);
    const handle=createRef<PageHandle>();
    const reviewRef=createRef<{reveal():void}>();
    flushSync(() => root.render(<PilotPage actions={actions} initial={initial} handle={handle} reviewRef={reviewRef}/>));
    return {...handle.current!,revealReview:() => reviewRef.current?.reveal(),unmount:() => root.unmount()};
}
