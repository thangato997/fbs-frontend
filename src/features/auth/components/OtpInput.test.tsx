import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '@/i18n';
import { OtpInput } from './OtpInput';

function ControlledOtpHarness({ initialValue = '' }: { initialValue?: string }) {
  const [value, setValue] = useState(initialValue);
  return (
    <div>
      <OtpInput value={value} onChange={setValue} />
      <output data-testid="otp-value">{value}</output>
    </div>
  );
}

describe('OtpInput 6-box keyboard & paste interactions (FE-09)', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('vi');
  });

  it('auto-advances focus on numeric input, ignores non-digits, and navigates back on Backspace & Arrow keys', async () => {
    const user = userEvent.setup();
    render(<ControlledOtpHarness />);

    const box1 = screen.getByLabelText('Chữ số OTP thứ 1');
    const box2 = screen.getByLabelText('Chữ số OTP thứ 2');
    const box3 = screen.getByLabelText('Chữ số OTP thứ 3');

    await user.click(box1);
    await user.keyboard('a84');

    expect(screen.getByTestId('otp-value')).toHaveTextContent('84');
    expect(box3).toHaveFocus();

    // Backspace on empty box3 moves back and clears box2
    await user.keyboard('{Backspace}');
    expect(screen.getByTestId('otp-value')).toHaveTextContent('8');
    expect(box2).toHaveFocus();

    // ArrowLeft moves to box1, ArrowRight moves back to box2
    await user.keyboard('{ArrowLeft}');
    expect(box1).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(box2).toHaveFocus();
  });

  it('extracts up to 6 digits when pasting formatted codes with spaces or dashes', () => {
    render(<ControlledOtpHarness />);

    const box1 = screen.getByLabelText('Chữ số OTP thứ 1');
    const box6 = screen.getByLabelText('Chữ số OTP thứ 6');

    fireEvent.paste(box1, {
      clipboardData: { getData: () => '842 - 91099' },
    });

    expect(screen.getByTestId('otp-value')).toHaveTextContent('842910');
    expect(box6).toHaveFocus();
  });

  it('replaces from box 1 when pasting a full 6-digit code from a middle box and clears the current box on Delete', async () => {
    const user = userEvent.setup();
    render(<ControlledOtpHarness initialValue="123" />);

    const box2 = screen.getByLabelText('Chữ số OTP thứ 2');
    const box3 = screen.getByLabelText('Chữ số OTP thứ 3');
    const box6 = screen.getByLabelText('Chữ số OTP thứ 6');

    fireEvent.paste(box3, {
      clipboardData: { getData: () => '842910' },
    });

    expect(screen.getByTestId('otp-value')).toHaveTextContent('842910');
    expect(box6).toHaveFocus();

    await user.click(box2);
    await user.keyboard('{Delete}');
    expect(screen.getByTestId('otp-value')).toHaveTextContent('82910');
    expect(box2).toHaveFocus();
  });
});
