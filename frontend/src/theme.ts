import { extendTheme, type ThemeConfig } from '@chakra-ui/react';
import { mode } from '@chakra-ui/theme-tools';

// Configuration du mode sombre/clair
const config: ThemeConfig = {
  initialColorMode: 'light',
  useSystemColorMode: true,
};

// Palette de couleurs
const colors = {
  brand: {
    50: '#e6f7ff',
    100: '#b3e0ff',
    200: '#80c8ff',
    300: '#4dafff',
    400: '#1a96ff',
    500: '#0077e6',
    600: '#005cb3',
    700: '#004180',
    800: '#00264d',
    900: '#000c1a',
  },
  gray: {
    50: '#f9fafb',
    100: '#f3f4f6',
    200: '#e5e7eb',
    300: '#d1d5db',
    400: '#9ca3af',
    500: '#6b7280',
    600: '#4b5563',
    700: '#374151',
    800: '#1f2937',
    900: '#111827',
  },
  success: {
    50: '#f0fdf4',
    100: '#dcfce7',
    200: '#bbf7d0',
    300: '#86efac',
    400: '#4ade80',
    500: '#22c55e',
    600: '#16a34a',
    700: '#15803d',
    800: '#166534',
    900: '#14532d',
  },
  error: {
    50: '#fef2f2',
    100: '#fee2e2',
    200: '#fecaca',
    300: '#fca5a5',
    400: '#f87171',
    500: '#ef4444',
    600: '#dc2626',
    700: '#b91c1c',
    800: '#991b1b',
    900: '#7f1d1d',
  },
  warning: {
    50: '#fffbeb',
    100: '#fef3c7',
    200: '#fde68a',
    300: '#fcd34d',
    400: '#fbbf24',
    500: '#f59e0b',
    600: '#d97706',
    700: '#b45309',
    800: '#92400e',
    900: '#78350f',
  },
  info: {
    50: '#eff6ff',
    100: '#dbeafe',
    200: '#bfdbfe',
    300: '#93c5fd',
    400: '#60a5fa',
    500: '#3b82f6',
    600: '#2563eb',
    700: '#1d4ed8',
    800: '#1e40af',
    900: '#1e3a8a',
  },
};

// Typographie
const fonts = {
  heading: `'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, 'Open Sans', 'Helvetica Neue', sans-serif`,
  body: `'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, 'Open Sans', 'Helvetica Neue', sans-serif`,
  mono: `'Fira Code', 'SFMono-Regular', Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace`,
};

// Tailles d'écran personnalisées
const breakpoints = {
  sm: '30em', // 480px
  md: '48em', // 768px
  lg: '62em', // 992px
  xl: '80em', // 1280px
  '2xl': '96em', // 1536px
};

// Styles globaux
const styles = {
  global: (props: any) => ({
    body: {
      fontFamily: 'body',
      color: mode('gray.800', 'whiteAlpha.900')(props),
      bg: mode('gray.50', 'gray.900')(props),
      lineHeight: 'base',
      overflowX: 'hidden',
    },
    'html, body, #root': {
      height: '100%',
    },
    '::-webkit-scrollbar': {
      width: '8px',
      height: '8px',
    },
    '::-webkit-scrollbar-track': {
      background: mode('gray.100', 'gray.800')(props),
    },
    '::-webkit-scrollbar-thumb': {
      background: mode('gray.300', 'gray.600')(props),
      borderRadius: '4px',
    },
    '::-webkit-scrollbar-thumb:hover': {
      background: mode('gray.400', 'gray.500')(props),
    },
  }),
};

// Composants personnalisés
const components = {
  Button: {
    baseStyle: {
      fontWeight: 'medium',
      borderRadius: 'md',
      _focus: {
        boxShadow: 'none',
      },
    },
    variants: {
      solid: (props: any) => ({
        bg: mode('brand.500', 'brand.400')(props),
        color: 'white',
        _hover: {
          bg: mode('brand.600', 'brand.300')(props),
          _disabled: {
            bg: mode('brand.500', 'brand.400')(props),
          },
        },
        _active: {
          bg: mode('brand.700', 'brand.300')(props),
        },
      }),
      outline: (props: any) => ({
        borderColor: mode('gray.200', 'gray.600')(props),
        _hover: {
          bg: mode('gray.50', 'whiteAlpha.100')(props),
        },
        _active: {
          bg: mode('gray.100', 'whiteAlpha.200')(props),
        },
      }),
      ghost: (props: any) => ({
        _hover: {
          bg: mode('gray.100', 'whiteAlpha.200')(props),
        },
        _active: {
          bg: mode('gray.200', 'whiteAlpha.300')(props),
        },
      }),
      link: (props: any) => ({
        color: mode('brand.600', 'brand.400')(props),
        _hover: {
          textDecoration: 'none',
          color: mode('brand.700', 'brand.300')(props),
        },
      }),
    },
  },
  Input: {
    baseStyle: {
      field: {
        _focus: {
          borderColor: 'brand.400',
          boxShadow: '0 0 0 1px var(--chakra-colors-brand-400)',
        },
      },
    },
    defaultProps: {
      focusBorderColor: 'brand.400',
    },
  },
  Textarea: {
    defaultProps: {
      focusBorderColor: 'brand.400',
    },
  },
  Select: {
    defaultProps: {
      focusBorderColor: 'brand.400',
    },
  },
  Checkbox: {
    baseStyle: {
      control: {
        _focus: {
          boxShadow: '0 0 0 3px var(--chakra-colors-brand-100)',
          _dark: {
            boxShadow: '0 0 0 3px var(--chakra-colors-brand-900)',
          },
        },
      },
    },
  },
  Card: {
    baseStyle: (props: any) => ({
      container: {
        bg: mode('white', 'gray.800')(props),
        borderRadius: 'lg',
        boxShadow: 'sm',
        _hover: {
          boxShadow: 'md',
        },
      },
    }),
  },
  Menu: {
    baseStyle: (props: any) => ({
      item: {
        _focus: {
          bg: mode('gray.100', 'whiteAlpha.200')(props),
        },
        _active: {
          bg: mode('gray.200', 'whiteAlpha.300')(props),
        },
      },
    }),
  },
};

// Espacements
const space = {
  px: '1px',
  0.5: '0.125rem',
  1: '0.25rem',
  1.5: '0.375rem',
  2: '0.5rem',
  2.5: '0.625rem',
  3: '0.75rem',
  3.5: '0.875rem',
  4: '1rem',
  5: '1.25rem',
  6: '1.5rem',
  7: '1.75rem',
  8: '2rem',
  9: '2.25rem',
  10: '2.5rem',
  12: '3rem',
  14: '3.5rem',
  16: '4rem',
  20: '5rem',
  24: '6rem',
  28: '7rem',
  32: '8rem',
  36: '9rem',
  40: '10rem',
  44: '11rem',
  48: '12rem',
  52: '13rem',
  56: '14rem',
  60: '15rem',
  64: '16rem',
  72: '18rem',
  80: '20rem',
  96: '24rem',
};

// Tailles de police
const fontSizes = {
  xs: '0.75rem',
  sm: '0.875rem',
  md: '1rem',
  lg: '1.125rem',
  xl: '1.25rem',
  '2xl': '1.5rem',
  '3xl': '1.875rem',
  '4xl': '2.25rem',
  '5xl': '3rem',
  '6xl': '3.75rem',
  '7xl': '4.5rem',
  '8xl': '6rem',
  '9xl': '8rem',
};

// Épaisseurs de police
const fontWeights = {
  hairline: 100,
  thin: 200,
  light: 300,
  normal: 400,
  medium: 500,
  semibold: 600,
  bold: 700,
  extrabold: 800,
  black: 900,
};

// Hauteurs de ligne
const lineHeights = {
  normal: 'normal',
  none: 1,
  shorter: 1.25,
  short: 1.375,
  base: 1.5,
  tall: 1.625,
  taller: '2',
};

// Rayons de bordure
const radii = {
  none: '0',
  sm: '0.125rem',
  base: '0.25rem',
  md: '0.375rem',
  lg: '0.5rem',
  xl: '0.75rem',
  '2xl': '1rem',
  '3xl': '1.5rem',
  full: '9999px',
};

// Ombres
const shadows = {
  xs: '0 1px 2px 0 rgba(0, 0, 0, 0.05)',
  sm: '0 1px 3px 0 rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.06)',
  base: '0 1px 3px 0 rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.06)',
  md: '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)',
  lg: '0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)',
  xl: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
  '2xl': '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
  inner: 'inset 0 2px 4px 0 rgba(0, 0, 0, 0.06)',
  outline: '0 0 0 3px rgba(66, 153, 225, 0.5)',
  none: 'none',
};

// Z-index
const zIndices = {
  hide: -1,
  auto: 'auto',
  base: 0,
  docked: 10,
  dropdown: 1000,
  sticky: 1100,
  banner: 1200,
  overlay: 1300,
  modal: 1400,
  popover: 1500,
  skipLink: 1600,
  toast: 1700,
  tooltip: 1800,
};

// Création du thème
const theme = extendTheme({
  config,
  colors,
  fonts,
  breakpoints,
  styles,
  components,
  space,
  fontSizes,
  fontWeights,
  lineHeights,
  radii,
  shadows,
  zIndices,
});

export default theme;
