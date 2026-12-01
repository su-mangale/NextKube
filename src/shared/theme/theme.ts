'use client';

import { createTheme } from '@mui/material/styles';

export const MONO_FONT_FAMILY =
  '"Geist Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

export const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)';
export const EASE_IN_OUT = 'cubic-bezier(0.77, 0, 0.175, 1)';

export const SURFACE_TOKENS = {
  dark: {
    canvas: '#0a0c10',
    surface: '#101319',
    subtle: '#161a22',
    border: 'rgba(255, 255, 255, 0.08)',
    borderStrong: 'rgba(255, 255, 255, 0.14)',
    textPrimary: '#eef1f6',
    textSecondary: '#8b95a7',
    accent: '#3b82f6',
  },
  light: {
    canvas: '#f6f7f9',
    surface: '#ffffff',
    subtle: '#eef1f4',
    border: 'rgba(15, 23, 42, 0.09)',
    borderStrong: 'rgba(15, 23, 42, 0.16)',
    textPrimary: '#111827',
    textSecondary: '#4b5563',
    accent: '#2563eb',
  },
} as const;

export const getGlassSurfaceStyle = (mode: 'light' | 'dark') => {
  const t = SURFACE_TOKENS[mode];
  return {
    bgcolor: t.surface,
    border: '1px solid',
    borderColor: t.border,
    boxShadow: 'none',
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
              main: '#d97706',
              light: '#f59e0b',
              dark: '#b45309',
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
        '"Geist", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
      h1: {
        fontSize: '1.875rem',
        fontWeight: 600,
        letterSpacing: '-0.025em',
      },
      h2: {
        fontSize: '1.375rem',
        fontWeight: 600,
        letterSpacing: '-0.02em',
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
      },
    },
    shape: {
      borderRadius: 8,
    },
    components: {
      MuiButton: {
        styleOverrides: {
          root: {
            boxShadow: 'none',
            borderRadius: 7,
            transition: `background-color 150ms ${EASE_OUT}, border-color 150ms ${EASE_OUT}, color 150ms ${EASE_OUT}, transform 120ms ${EASE_OUT}`,
            '&:hover': {
              boxShadow: 'none',
            },
            '&:active': {
              transform: 'scale(0.98)',
            },
          },
        },
      },
      MuiIconButton: {
        styleOverrides: {
          root: {
            transition: `background-color 150ms ${EASE_OUT}, border-color 150ms ${EASE_OUT}, color 150ms ${EASE_OUT}, transform 120ms ${EASE_OUT}`,
            '&:active': {
              transform: 'scale(0.96)',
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
            boxShadow: 'none',
            border: `1px solid ${t.border}`,
          },
        },
      },
      MuiChip: {
        styleOverrides: {
          root: {
            fontWeight: 500,
            borderRadius: 6,
          },
        },
      },
      MuiTableCell: {
        styleOverrides: {
          root: {
            borderBottom: `1px solid ${t.border}`,
            padding: '9px 14px',
            fontSize: '0.8125rem',
          },
          head: {
            fontWeight: 600,
            fontSize: '0.75rem',
            letterSpacing: '0.01em',
            backgroundColor: t.subtle,
            color: t.textSecondary,
          },
        },
      },
      MuiTableRow: {
        styleOverrides: {
          root: {
            '&.MuiTableRow-hover:hover': {
              backgroundColor:
                mode === 'dark' ? 'rgba(255, 255, 255, 0.03)' : 'rgba(15, 23, 42, 0.025)',
            },
          },
        },
      },
      MuiDialog: {
        styleOverrides: {
          paper: {
            backgroundColor: t.surface,
            border: `1px solid ${t.borderStrong}`,
            boxShadow:
              mode === 'dark'
                ? '0 20px 50px rgba(0, 0, 0, 0.65)'
                : '0 20px 44px rgba(15, 23, 42, 0.14)',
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
