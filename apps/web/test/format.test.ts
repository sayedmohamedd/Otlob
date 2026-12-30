import { describe, expect, it } from 'vitest';
import {
  caloriesFact,
  countFact,
  dishFacts,
  heatFact,
  prepFact,
  weightFact,
} from '../src/lib/format';

describe('dish facts', () => {
  it('says nothing for a dish the kitchen has not described', () => {
    expect(weightFact(null)).toBeNull();
    expect(caloriesFact(null)).toBeNull();
    expect(heatFact(null)).toBeNull();
    expect(heatFact(0)).toBeNull();
    expect(prepFact(0)).toBeNull();
  });

  it('never invents a number: only facts that were sent come back', () => {
    const facts = dishFacts({
      prepSeconds: 360,
      weightGrams: null,
      calories: null,
      heatLevel: null,
    });
    expect(facts).toEqual([{ key: 'prep', value: '6', label: 'دقايق' }]);
  });

  it('orders the row as weight, calories, heat, then prep', () => {
    const facts = dishFacts({ prepSeconds: 90, weightGrams: 600, calories: 520, heatLevel: 2 });
    expect(facts.map((fact) => fact.key)).toEqual(['weight', 'calories', 'heat', 'prep']);
  });

  it('agrees with the Arabic number: one minute, two minutes, then a count', () => {
    expect(prepFact(30)).toEqual({ key: 'prep', value: null, label: 'أقل من دقيقة' });
    expect(prepFact(60)).toEqual({ key: 'prep', value: null, label: 'دقيقة' });
    expect(prepFact(120)).toEqual({ key: 'prep', value: null, label: 'دقيقتين' });
    expect(prepFact(300)).toEqual({ key: 'prep', value: '5', label: 'دقايق' });
    expect(prepFact(900)).toEqual({ key: 'prep', value: '15', label: 'دقيقة' });
  });

  it('counts a category the way Arabic counts it', () => {
    expect(countFact(1)).toEqual({ value: null, label: 'صنف واحد' });
    expect(countFact(2)).toEqual({ value: null, label: 'صنفين' });
    expect(countFact(4)).toEqual({ value: '4', label: 'أصناف' });
    expect(countFact(24)).toEqual({ value: '24', label: 'صنف' });
  });
});
