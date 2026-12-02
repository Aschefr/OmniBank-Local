export function BudgetIcon({ name, size = 16 }: { name: string; size?: number }) {
    return <svg className="bv-ico" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><use href={'/static/img/budget-icons.svg#' + name} /></svg>;
}
