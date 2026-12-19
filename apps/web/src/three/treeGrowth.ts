export const treeColors: Record<string,string> = {
  code:'#ff9955', writing:'#ffde9e', research:'#73e1c4', design:'#fa92be', data:'#a7a2ff', ops:'#75ccfe', other:'#ffefae',
};
export function treeGrowth(works: string[], shops: Iterable<{workshop?:{trade:string;level:number}|null}>) {
  const scores = new Map<string,number>();
  for (const {workshop} of shops) if (workshop?.level)
    scores.set(workshop.trade,(scores.get(workshop.trade)??0)+workshop.level);
  const trade = [...scores].sort(([a,x],[b,y])=>y-x || a.localeCompare(b))[0]?.[0] ?? 'other';
  const level = Math.min(10,new Set(works).size);
  return { trade, level, color: treeColors[trade] ?? '#ffefae' };
}
