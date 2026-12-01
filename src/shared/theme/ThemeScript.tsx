import React from 'react';

/**
 * Blocking script executed in the document head before first paint.
 * Reads the user's persisted theme preference ('ykp-theme-mode') from localStorage
 * and applies data-theme and baseline background styling to eliminate hydration flashes.
 */
export function ThemeScript() {
  return (
    <script
      dangerouslySetInnerHTML={{
        __html: `
          (function() {
            try {
              var m = localStorage.getItem('ykp-theme-mode');
              var mode = (m === 'light') ? 'light' : 'dark';
              document.documentElement.setAttribute('data-theme', mode);
              if (mode === 'light') {
                document.documentElement.style.backgroundColor = '#f6f7f9';
                document.documentElement.style.color = '#111827';
              } else {
                document.documentElement.style.backgroundColor = '#0a0c10';
                document.documentElement.style.color = '#eef1f6';
              }
            } catch(e) {}
          })();
        `,
      }}
    />
  );
}

export default ThemeScript;
