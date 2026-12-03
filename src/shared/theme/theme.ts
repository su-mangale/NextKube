'use client';

import { createTheme } from '@mui/material/styles';

export const MONO_FONT_FAMILY =
  'var(--font-mono), "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

export const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)';
export const EASE_IN_OUT = 'cubic-bezier(0.77, 0, 0.175, 1)';

export const SURFACE_TOKENS = {
  dark: {
    canvas: '#090b10',
    chrome: '#0c0f16',
    surface: '#111622',
    subtle: '#161c2b',
    inputBg: '#0b0e14',
    border: 'rgba(255, 255, 255, 0.065)',
    borderStrong: 'rgba(255, 255, 255, 0.13)',
    highlight: 'inset 0 1px 0 rgba(255, 255, 255, 0.045)',
    cardShadow: '0 2px 10px rgba(0, 0, 0, 0.36)',
    textPrimary: '#eef1f6',
    textSecondary: '#8e98ab',
    accent: '#3b82f6',
  },
  light: {
    canvas: '#f6f8fb',
    chrome: '#fafbfd',
    surface: '#ffffff',
    subtle: '#f2f5fa',
    inputBg: '#f9fafc',
    border: 'rgba(15, 23, 42, 0.075)',
    borderStrong: 'rgba(15, 23, 42, 0.14)',
    highlight: 'inset 0 1px 0 rgba(255, 255, 255, 0.95)',
    cardShadow: '0 1px 2px rgba(15, 23, 42, 0.04), 0 4px 14px rgba(15, 23, 42, 0.03)',
    textPrimary: '#0f172a',
    textSecondary: '#475569',
    accent: '#2563eb',
  },
} as const;

export const getGlassSurfaceStyle = (mode: 'light' | 'dark') => {
  const t = SURFACE_TOKENS[mode];
  return {
    bgcolor: t.surface,
    border: '1px solid',
    borderColor: t.border,
    boxShadow: `${t.highlight}, ${t.cardShadow}`,
  };
};

export const getGlassCardStyle = (mode: 'light' | 'dark') => {
  const t = SURFACE_TOKENS[mode];
  return {
    ...getGlassSurfaceStyle(mode),
    transition: `border-color 160ms ${EASE_OUT}, background-color 160ms ${EASE_OUT}`,
    '@media (hover: hover) and (pointer: fine)': {
      '&:hover': {
        borderColor: t.borderStrong,
      },
    },
  };
};

export const getTheme = (mode: 'light' | 'dark') => {
  const t = SURFACE_TOKENS[mode];

  return createTheme({
    palette: {
      mode,
      ...(mode === 'dark'
        ? {
            primary: {
              main: '#3b82f6',
              light: '#60a5fa',
              dark: '#2563eb',
              contrastText: '#ffffff',
            },
            secondary: {
              main: '#64748b',
              light: '#94a3b8',
              dark: '#475569',
            },
            background: {
              default: t.canvas,
              paper: t.surface,
            },
            text: {
              primary: t.textPrimary,
              secondary: t.textSecondary,
            },
            divider: t.border,
            success: {
              main: '#10b981',
              light: '#34d399',
              dark: '#059669',
            },
            warning: {
              main: '#f59e0b',
              light: '#fbbf24',
              dark: '#d97706',
            },
            error: {
              main: '#ef4444',
              light: '#f87171',
              dark: '#dc2626',
            },
            info: {
              main: '#3b82f6',
              light: '#60a5fa',
              dark: '#2563eb',
            },
          }
        : {
            primary: {
              main: '#2563eb',
              light: '#3b82f6',
              dark: '#1d4ed8',
              contrastText: '#ffffff',
            },
            secondary: {
              main: '#475569',
              light: '#64748b',
              dark: '#334155',
            },
            background: {
              default: t.canvas,
              paper: t.surface,
            },
            text: {
              primary: t.textPrimary,
              secondary: t.textSecondary,
            },
            divider: t.border,
            success: {
              main: '#059669',
              light: '#10b981',
              dark: '#047857',
            },
            warning: {
              main: '#d97706',
              light: '#f59e0b',
              dark: '#b45309',
            },
            error: {
              main: '#dc2626',
              light: '#ef4444',
              dark: '#b91c1c',
            },
            info: {
              main: '#2563eb',
              light: '#3b82f6',
              dark: '#1d4ed8',
            },
          }),
    },
    typography: {
      fontFamily:
        'var(--font-sans), "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
      h1: {
        fontSize: '1.875rem',
        fontWeight: 600,
        letterSpacing: '-0.028em',
      },
      h2: {
        fontSize: '1.375rem',
        fontWeight: 600,
        letterSpacing: '-0.022em',
      },
      h3: {
        fontSize: '1.125rem',
        fontWeight: 600,
        letterSpacing: '-0.015em',
      },
      h4: {
        fontSize: '1rem',
        fontWeight: 600,
        letterSpacing: '-0.01em',
      },
      h5: {
        fontSize: '0.9375rem',
        fontWeight: 600,
      },
      h6: {
        fontSize: '0.875rem',
        fontWeight: 600,
      },
      body1: {
        fontSize: '0.875rem',
        lineHeight: 1.5,
      },
      body2: {
        fontSize: '0.8125rem',
        lineHeight: 1.45,
      },
      button: {
        textTransform: 'none',
        fontWeight: 500,
        fontSize: '0.8125rem',
        letterSpacing: '-0.005em',
      },
    },
    shape: {
      borderRadius: 8,
    },
    components: {
      MuiButton: {
        styleOverrides: {
          root: {
            borderRadius: 8,
            boxShadow: 'none',
            transition: `background-color 150ms ${EASE_OUT}, border-color 150ms ${EASE_OUT}, box-shadow 150ms ${EASE_OUT}, color 150ms ${EASE_OUT}, transform 120ms ${EASE_OUT}`,
            '&:active:not(.Mui-disabled)': {
              transform: 'scale(0.98)',
            },
            '&.MuiButton-containedPrimary': {
              background: 'linear-gradient(180deg, #4b8df8 0%, #2563eb 100%)',
              border: '1px solid #1d4ed8',
              boxShadow:
                mode === 'dark'
                  ? 'inset 0 1px 0 rgba(255, 255, 255, 0.24), 0 1px 3px rgba(0, 0, 0, 0.35)'
                  : 'inset 0 1px 0 rgba(255, 255, 255, 0.28), 0 1px 2px rgba(37, 99, 235, 0.25)',
              '&:hover': {
                background: 'linear-gradient(180deg, #5a97fa 0%, #1d4ed8 100%)',
                boxShadow:
                  mode === 'dark'
                    ? 'inset 0 1px 0 rgba(255, 255, 255, 0.28), 0 3px 10px rgba(37, 99, 235, 0.35)'
                    : 'inset 0 1px 0 rgba(255, 255, 255, 0.32), 0 3px 8px rgba(37, 99, 235, 0.28)',
              },
              '&.Mui-disabled': {
                background: mode === 'dark' ? 'rgba(255, 255, 255, 0.08)' : 'rgba(15, 23, 42, 0.08)',
                borderColor: 'transparent',
                boxShadow: 'none',
              },
            },
            '&.MuiButton-containedError': {
              background: 'linear-gradient(180deg, #ef4444 0%, #dc2626 100%)',
              border: '1px solid #b91c1c',
              boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.22), 0 1px 2px rgba(0, 0, 0, 0.25)',
              '&:hover': {
                background: 'linear-gradient(180deg, #f87171 0%, #b91c1c 100%)',
              },
            },
            '&.MuiButton-outlined': {
              borderColor: t.borderStrong,
              backgroundColor: mode === 'dark' ? 'rgba(255, 255, 255, 0.025)' : '#ffffff',
              boxShadow:
                mode === 'dark'
                  ? 'inset 0 1px 0 rgba(255, 255, 255, 0.04)'
                  : '0 1px 2px rgba(15, 23, 42, 0.04)',
              '&:hover': {
                borderColor:
                  mode === 'dark' ? 'rgba(255, 255, 255, 0.24)' : 'rgba(15, 23, 42, 0.28)',
                backgroundColor: mode === 'dark' ? 'rgba(255, 255, 255, 0.06)' : '#f8fafc',
                boxShadow:
                  mode === 'dark'
                    ? 'inset 0 1px 0 rgba(255, 255, 255, 0.06)'
                    : '0 1px 3px rgba(15, 23, 42, 0.07)',
              },
            },
          },
        },
      },
      MuiIconButton: {
        styleOverrides: {
          root: {
            transition: `background-color 150ms ${EASE_OUT}, border-color 150ms ${EASE_OUT}, color 150ms ${EASE_OUT}, transform 120ms ${EASE_OUT}`,
            '&:active:not(.Mui-disabled)': {
              transform: 'scale(0.96)',
            },
          },
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            borderRadius: 8,
            transition: `background-color 150ms ${EASE_OUT}, box-shadow 150ms ${EASE_OUT}`,
            '& .MuiOutlinedInput-notchedOutline': {
              borderColor: t.borderStrong,
              transition: `border-color 140ms ${EASE_OUT}, box-shadow 140ms ${EASE_OUT}`,
            },
            '&:hover:not(.Mui-disabled):not(.Mui-error) .MuiOutlinedInput-notchedOutline': {
              borderColor:
                mode === 'dark' ? 'rgba(255, 255, 255, 0.25)' : 'rgba(15, 23, 42, 0.28)',
            },
            '&.Mui-focused:not(.Mui-error) .MuiOutlinedInput-notchedOutline': {
              borderColor:
                mode === 'dark' ? 'rgba(238, 241, 246, 0.45)' : 'rgba(15, 23, 42, 0.45)',
              borderWidth: '1px',
              boxShadow:
                mode === 'dark'
                  ? '0 0 0 3px rgba(255, 255, 255, 0.07)'
                  : '0 0 0 3px rgba(15, 23, 42, 0.07)',
            },
          },
        },
      },
      MuiPaper: {
        styleOverrides: {
          root: {
            backgroundImage: 'none',
          },
        },
      },
      MuiCard: {
        styleOverrides: {
          root: {
            backgroundImage: 'none',
            boxShadow: `${t.highlight}, ${t.cardShadow}`,
            border: `1px solid ${t.border}`,
          },
        },
      },
      MuiChip: {
        styleOverrides: {
          root: {
            fontWeight: 500,
            borderRadius: 6,
            transition: 'background-color 150ms cubic-bezier(0.16, 1, 0.3, 1), border-color 150ms cubic-bezier(0.16, 1, 0.3, 1)',
          },
        },
      },
      MuiTableCell: {
        styleOverrides: {
          root: {
            borderBottom: `1px solid ${t.border}`,
            padding: '10px 14px',
            fontSize: '0.8125rem',
            transition: 'padding 160ms cubic-bezier(0.16, 1, 0.3, 1)',
          },
          head: {
            fontWeight: 600,
            fontSize: '0.7rem',
            letterSpacing: '0.04em',
            textTransform: 'uppercase',
            backgroundColor:
              mode === 'dark' ? 'rgba(17, 22, 34, 0.88)' : 'rgba(248, 250, 252, 0.92)',
            backdropFilter: 'blur(10px)',
            borderBottom: `1px solid ${t.borderStrong}`,
            color: t.textSecondary,
          },
        },
      },
      MuiTableRow: {
        styleOverrides: {
          root: {
            transition: 'background-color 140ms cubic-bezier(0.16, 1, 0.3, 1)',
            '&.MuiTableRow-hover:hover': {
              backgroundColor:
                mode === 'dark' ? 'rgba(255, 255, 255, 0.035)' : 'rgba(15, 23, 42, 0.028)',
            },
          },
        },
      },
      MuiTabs: {
        styleOverrides: {
          indicator: {
            transition: 'all 200ms cubic-bezier(0.32, 0.72, 0, 1)',
            borderRadius: 2,
          },
        },
      },
      MuiTab: {
        styleOverrides: {
          root: {
            textTransform: 'none',
            fontWeight: 500,
            transition: 'color 150ms cubic-bezier(0.16, 1, 0.3, 1), background-color 150ms cubic-bezier(0.16, 1, 0.3, 1)',
          },
        },
      },
      MuiMenu: {
        styleOverrides: {
          paper: {
            backgroundColor: mode === 'dark' ? 'rgba(16, 20, 29, 0.94)' : 'rgba(255, 255, 255, 0.96)',
            backdropFilter: 'blur(12px)',
            border: `1px solid ${t.borderStrong}`,
            borderRadius: 10,
            boxShadow:
              mode === 'dark'
                ? '0 16px 40px rgba(0, 0, 0, 0.6)'
                : '0 16px 36px rgba(15, 23, 42, 0.12)',
          },
        },
      },
      MuiTooltip: {
        styleOverrides: {
          tooltip: {
            backgroundColor: mode === 'dark' ? 'rgba(17, 24, 39, 0.95)' : 'rgba(15, 23, 42, 0.92)',
            backdropFilter: 'blur(8px)',
            border: '1px solid rgba(255, 255, 255, 0.1)',
            borderRadius: 7,
            fontSize: '0.75rem',
            fontWeight: 500,
            padding: '5px 10px',
            boxShadow: '0 8px 24px rgba(0, 0, 0, 0.35)',
          },
        },
      },
      MuiLinearProgress: {
        styleOverrides: {
          root: {
            borderRadius: 999,
            overflow: 'hidden',
          },
          bar: {
            borderRadius: 999,
            transition: 'transform 260ms cubic-bezier(0.16, 1, 0.3, 1)',
          },
        },
      },
      MuiSwitch: {
        styleOverrides: {
          thumb: {
            transition: 'transform 160ms cubic-bezier(0.32, 0.72, 0, 1)',
          },
        },
      },
      MuiDialog: {
        styleOverrides: {
          paper: {
            backgroundColor: t.surface,
            border: `1px solid ${t.borderStrong}`,
            animation: 'portlightPanelScaleIn 180ms cubic-bezier(0.16, 1, 0.3, 1)',
            boxShadow:
              mode === 'dark'
                ? 'inset 0 1px 0 rgba(255, 255, 255, 0.06), 0 24px 60px rgba(0, 0, 0, 0.7)'
                : '0 24px 56px rgba(15, 23, 42, 0.16)',
          },
        },
      },
      MuiDrawer: {
        styleOverrides: {
          paper: {
            backgroundColor: t.surface,
            borderLeft: `1px solid ${t.border}`,
          },
        },
      },
    },
  });
};
