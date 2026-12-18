import { describe, expect, it } from 'vitest';
import { freshBody } from '../src/game/body';
import { topNeed } from '../src/game/needs';

const all = { has: () => true, ownsJacket: true, wearing: false, resting: false };

describe('the one need shown on the trail', () => {
  it('shows nothing while the hiker is fine', () => {
    expect(topNeed(freshBody(), all)).toBeUndefined();
  });

  it('names a low meter and the item that helps', () => {
    expect(topNeed({ ...freshBody(), thirst: 20 }, all)).toEqual({ title: 'Thirsty', act: 'drink' });
    expect(topNeed({ ...freshBody(), hunger: 20 }, all)).toEqual({ title: 'Hungry', act: 'eat' });
    expect(topNeed({ ...freshBody(), ams: 0.4 }, all)).toEqual({ title: 'Headache', act: 'meds' });
  });

  it('puts the worst need first', () => {
    expect(topNeed({ ...freshBody(), hunger: 10, thirst: 10, health: 20 }, all)?.title).toBe('Hurt');
    expect(topNeed({ ...freshBody(), hunger: 10, thirst: 10 }, all)?.title).toBe('Thirsty');
  });

  it('gives advice instead when nothing carried helps', () => {
    const none = { ...all, has: () => false };
    expect(topNeed({ ...freshBody(), thirst: 20 }, none)).toEqual({ title: 'Thirsty', advice: 'huts and camps have water' });
  });

  it('offers the jacket for the cold and asks to take it off when too warm', () => {
    expect(topNeed({ ...freshBody(), warmth: 20 }, all)).toEqual({ title: 'Cold', act: 'jacketOn' });
    expect(topNeed({ ...freshBody(), warmth: 20 }, { ...all, wearing: true })?.act).toBeUndefined();
    expect(topNeed({ ...freshBody(), warmth: 90 }, { ...all, wearing: true })).toEqual({ title: 'Too warm', act: 'jacketOff' });
  });

  it('suggests sitting when tired, but not while already sitting', () => {
    expect(topNeed({ ...freshBody(), stamina: 10 }, all)).toEqual({ title: 'Tired', act: 'sit' });
    expect(topNeed({ ...freshBody(), stamina: 10 }, { ...all, resting: true })).toBeUndefined();
  });
});
