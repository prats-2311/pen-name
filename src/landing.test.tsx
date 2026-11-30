// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { Landing } from './screens/Landing';
import { SAMPLE_BILLS } from './samples/bills';

// The landing page must sell what makes the answers better, not only the privacy.
describe('landing page features', () => {
  afterEach(cleanup);
  const noop = () => {};

  it('says you can share your age, state or sex instead of your birth date and address', () => {
    render(<Landing onCheckBill={noop} onTrySample={noop} />);
    expect(screen.getByRole('heading', { name: /share a little, not who you are/i })).toBeTruthy();
    expect(screen.getByText(/your age instead of your full birth date/i)).toBeTruthy();
    expect(screen.getByText(/your state instead of your address/i)).toBeTruthy();
    expect(screen.getByText(/sex only if you choose/i)).toBeTruthy();
    expect(screen.getByText(/off until you turn it on/i)).toBeTruthy();
  });

  it('names the device checks and the side-by-side letter', () => {
    render(<Landing onCheckBill={noop} onTrySample={noop} />);
    expect(screen.getByRole('heading', { name: /your device double-checks/i })).toBeTruthy();
    expect(screen.getByText(/screenings that are usually free/i)).toBeTruthy();
    expect(screen.getByRole('heading', { name: /see what google saw/i })).toBeTruthy();
  });

  it('shows in the comparison card that an age and state can stand in for the birth date and address', () => {
    render(<Landing onCheckBill={noop} onTrySample={noop} />);
    expect(screen.getByText('Age 44 · Texas')).toBeTruthy();
    expect(screen.getByText(/only if you share them/i)).toBeTruthy();
  });

  it('no longer says the device only checks the math', () => {
    render(<Landing onCheckBill={noop} onTrySample={noop} />);
    expect(screen.queryByText(/checks the math/i)).toBeNull();
  });

  it('says the safe copy is for any document, not only medical bills', () => {
    render(<Landing onCheckBill={() => {}} onTrySample={() => {}} onTakeToAnyAi={() => {}} />);
    expect(screen.getByText(/works on any document/i)).toBeTruthy();
    expect(screen.getByText(/a lease, a bank letter, a job offer/i)).toBeTruthy();
  });

  it("the comparison card adds up to Maria's real bill total in both columns", () => {
    const { container } = render(<Landing onCheckBill={() => {}} onTrySample={() => {}} />);
    const er = SAMPLE_BILLS.find((b) => b.id === 'er-visit')!;
    expect(screen.getAllByText('$92.00')).toHaveLength(2);
    expect(screen.getAllByText(er.printedTotal)).toHaveLength(2);
    const amounts = [...container.querySelectorAll('.tabular strong')].map((e) => Number(e.textContent!.replace(/[$,]/g, '')));
    const charges = amounts.filter((a) => a !== Number(er.printedTotal.replace(/[$,]/g, '')));
    expect(charges.reduce((x, y) => x + y, 0) / 2).toBeCloseTo(Number(er.printedTotal.replace(/[$,]/g, '')), 2);
  });
});
