import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';

export function UnavailableRoute({title,message}:{title:string;message:string}) {
    return <><h2>{title}</h2><p>{message}</p></>;
}

export function mountUnavailableRoute(element:HTMLElement,title:string,message:string) {
    const root=createRoot(element);
    flushSync(()=>root.render(<UnavailableRoute title={title} message={message}/>));
    return {unmount:()=>root.unmount()};
}
