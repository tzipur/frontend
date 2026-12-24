import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import CodeInput from './CodeInput';

const LABEL = 'קוד אימות';

function Harness(props: { onComplete?: (digits: string) => void; onChange?: (digits: string) => void; verifying?: boolean; disabled?: boolean; invalid?: boolean }) {
  const [value, setValue] = useState('');
  return (
    <CodeInput
      label={LABEL}
      value={value}
      onChange={(digits) => {
        props.onChange?.(digits);
        setValue(digits);
      }}
      onComplete={props.onComplete ?? (() => {})}
      verifying={props.verifying}
      disabled={props.disabled}
      invalid={props.invalid}
      describedBy={props.invalid ? 'err' : undefined}
    />
  );
}

const input = () => screen.getByLabelText(LABEL);
const boxes = () => screen.getAllByTestId('code-box').map((box) => box.textContent);

describe('CodeInput', () => {
  it('is one input that works with the numeric keyboard and one-time-code autofill', () => {
    render(<Harness />);
    expect(input()).toHaveAttribute('autocomplete', 'one-time-code');
    expect(input()).toHaveAttribute('inputmode', 'numeric');
    expect(input()).not.toHaveAttribute('maxlength');
    expect(screen.getAllByTestId('code-box')).toHaveLength(6);
  });

  it('shows each typed digit in its box', () => {
    render(<Harness />);
    fireEvent.change(input(), { target: { value: '12' } });
    expect(boxes()).toEqual(['1', '2', '', '', '', '']);
  });

  it('calls onComplete once the sixth digit is in', () => {
    const onComplete = vi.fn();
    render(<Harness onComplete={onComplete} />);
    fireEvent.change(input(), { target: { value: '12345' } });
    expect(onComplete).not.toHaveBeenCalled();
    fireEvent.change(input(), { target: { value: '123456' } });
    expect(onComplete).toHaveBeenCalledExactlyOnceWith('123456');
  });

  it('keeps only the digits of a pasted code and cuts it to 6', () => {
    const onComplete = vi.fn();
    render(<Harness onComplete={onComplete} />);
    fireEvent.change(input(), { target: { value: ' 12-34 56 789' } });
    expect(input()).toHaveValue('123456');
    expect(onComplete).toHaveBeenCalledExactlyOnceWith('123456');
  });

  it('ignores letters', () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    fireEvent.change(input(), { target: { value: 'abc' } });
    expect(onChange).not.toHaveBeenCalled();
    expect(input()).toHaveValue('');
  });

  it('is read-only while verifying', () => {
    render(<Harness verifying />);
    expect(input()).toHaveAttribute('readonly');
    expect(input()).toHaveAttribute('aria-busy', 'true');
  });

  it('can be disabled', () => {
    render(<Harness disabled />);
    expect(input()).toBeDisabled();
  });

  it('marks a wrong code', () => {
    render(<Harness invalid />);
    expect(input()).toHaveAttribute('aria-invalid', 'true');
    expect(input()).toHaveAttribute('aria-describedby', 'err');
  });
});
