/**
 * A legacy screen assembles several method groups on one object. Type the fields supplied
 * by its other groups while preserving inference for this group's own methods and state.
 */
export function controllerMethods<Host>() {
    return <Members>(members: Members & ThisType<Members & Host>): Members => members;
}
