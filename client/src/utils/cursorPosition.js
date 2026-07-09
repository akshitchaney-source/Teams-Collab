// Helper to estimate cursor coordinates in a textarea
// Based on the textarea-caret-position algorithm

const properties = [
  'direction',
  'boxSizing',
  'width',
  'height',
  'overflowX',
  'overflowY',
  'borderTopWidth',
  'borderRightWidth',
  'borderBottomWidth',
  'borderLeftWidth',
  'borderStyle',
  'paddingTop',
  'paddingRight',
  'paddingBottom',
  'paddingLeft',
  'fontStyle',
  'fontVariant',
  'fontWeight',
  'fontStretch',
  'fontSize',
  'fontSizeAdjust',
  'lineHeight',
  'fontFamily',
  'textAlign',
  'textTransform',
  'textIndent',
  'textDecoration',
  'letterSpacing',
  'wordSpacing',
  'tabSize',
  'MozTabSize'
];

const isBrowser = typeof window !== 'undefined';
const isFirefox = isBrowser && window.navigator.userAgent.indexOf('Firefox') > -1;

export function getCaretCoordinates(element, position) {
  if (!isBrowser) return { top: 0, left: 0 };

  // Create mirror div
  const div = document.createElement('div');
  div.id = 'input-textarea-caret-position-mirror-div';
  document.body.appendChild(div);

  const style = div.style;
  const computed = window.getComputedStyle(element);

  // Transfer textarea styles to mirror div
  style.position = 'absolute';
  style.visibility = 'hidden';
  style.whiteSpace = 'pre-wrap';
  style.wordWrap = 'break-word';

  properties.forEach(prop => {
    style[prop] = computed[prop];
  });

  if (isFirefox) {
    if (element.scrollHeight > element.clientHeight) {
      style.overflowY = 'scroll';
    }
  } else {
    style.overflowY = 'hidden';
  }

  div.textContent = element.value.substring(0, position);

  const span = document.createElement('span');
  span.textContent = element.value.substring(position) || '.';
  div.appendChild(span);

  const coordinates = {
    top: span.offsetTop + parseInt(computed.borderTopWidth) - element.scrollTop,
    left: span.offsetLeft + parseInt(computed.borderLeftWidth) - element.scrollLeft,
    height: parseInt(computed.lineHeight) || 20
  };

  document.body.removeChild(div);

  return coordinates;
}
