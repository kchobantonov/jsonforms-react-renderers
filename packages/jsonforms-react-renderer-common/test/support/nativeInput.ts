import { act } from 'react';
import type { Root } from 'react-dom/client';
/** Use the native setter so React observes the simulated browser edit. */
export function setNativeValue(
  input: HTMLInputElement | HTMLTextAreaElement,
  text: string,
) {
  const prototype =
    input instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(input, text);
}

export function dispatchNativeInput(
  input: HTMLInputElement | HTMLTextAreaElement,
  text: string,
) {
  setNativeValue(input, text);
  Object.defineProperty(input.validity, 'badInput', {
    configurable: true,
    value: text !== '' && input.value === '',
  });
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

export async function settleNativeInput(ms = 30) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
}
export function disposeNativeInput(root: Root, host: HTMLElement) {
  act(() => root.unmount());
  host.remove();
}
