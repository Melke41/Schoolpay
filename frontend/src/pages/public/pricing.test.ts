import { expect, it } from 'vitest';
import { estimate, monthlyRate } from './pricing';

it('matches the enrollment contract on both sides of the threshold', () => {
  expect([0,150,250,251,800,3000].map(monthlyRate)).toEqual([1500,1500,1500,1505,4250,15250]);
  expect(() => monthlyRate(-1)).toThrow();
  expect(() => monthlyRate(99.5)).toThrow();
});
it('separates tuition volume from staff time and shows negative results', () => {
  expect(estimate(800,2500,80,150,40)).toEqual({
    monthly:4250, volume:2000000, labor:12000, saved:4800, net:550, breakEvenHours:28.34,
  });
  expect(estimate(800,2500,0,0,0)).toMatchObject({net:-4250,breakEvenHours:null});
});
