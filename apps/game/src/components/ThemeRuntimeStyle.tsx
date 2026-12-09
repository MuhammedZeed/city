import React, { useMemo } from 'react';
import {
  AdminConfig,
  normalizeGameUiTheme,
  sanitizeCustomUiCss,
} from '@enginora/shared';

interface ThemeRuntimeStyleProps {
  adminConfig?: AdminConfig;
}

export const ThemeRuntimeStyle: React.FC<ThemeRuntimeStyleProps> = ({
  adminConfig,
}) => {
  const cssText = useMemo(() => {
    const theme = normalizeGameUiTheme(adminConfig?.uiTheme);
    const effectiveBtnRadius =
      theme.buttonShape === 'pill'
        ? 999
        : theme.buttonShape === 'sharp'
          ? 4
          : theme.buttonRadiusPx;

    const surfaceBg =
      theme.cardStyle === 'solid_royal'
        ? theme.panelBgColor
        : theme.cardStyle === 'obsidian_gold'
          ? 'rgba(20, 18, 16, 0.92)'
          : theme.cardStyle === 'emerald_steel'
            ? 'rgba(7, 31, 26, 0.9)'
            : `linear-gradient(155deg, ${theme.panelBgColor}D4, ${theme.surfaceBgColor}C8)`;

    const subpanelBg =
      theme.cardStyle === 'solid_royal'
        ? theme.surfaceBgColor
        : theme.cardStyle === 'obsidian_gold'
          ? 'rgba(15, 13, 11, 0.85)'
          : theme.cardStyle === 'emerald_steel'
            ? 'rgba(4, 20, 17, 0.82)'
            : `${theme.surfaceBgColor}A6`;

    const borderCss =
      theme.cardStyle === 'obsidian_gold'
        ? `${theme.accentColor}75`
        : theme.cardStyle === 'emerald_steel'
          ? 'rgba(16, 185, 129, 0.35)'
          : theme.borderColor;

    const safeCustomCss = sanitizeCustomUiCss(theme.customCss);

    return `
:root {
  --eng-primary: ${theme.primaryColor};
  --eng-accent: ${theme.accentColor};
  --eng-surface: ${theme.surfaceBgColor};
  --eng-panel: ${theme.panelBgColor};
  --eng-border: ${borderCss};
  --eng-text: ${theme.textColor};
  --eng-radius-panel: ${theme.panelRadiusPx}px;
  --eng-radius-btn: ${effectiveBtnRadius}px;
  --eng-blur: ${theme.glassBlurPx}px;
  --eng-scale: ${(Math.min(115, Math.max(85, theme.uiScalePct || 100)) / 100).toFixed(2)};
}

.eng-shell,
.eng-auth-screen {
  background-color: var(--eng-surface) !important;
  color: var(--eng-text);
  font-size: calc(16px * var(--eng-scale, 1));
}

.eng-topbar {
  background-color: ${theme.surfaceBgColor}F2 !important;
  border-color: var(--eng-border) !important;
  backdrop-filter: blur(var(--eng-blur)) !important;
  -webkit-backdrop-filter: blur(var(--eng-blur)) !important;
}

.eng-sidebar {
  background-color: ${theme.surfaceBgColor}F5 !important;
  border-color: var(--eng-border) !important;
}

.eng-nav-btn {
  border-radius: var(--eng-radius-btn) !important;
  color: var(--eng-text);
}

.eng-nav-btn-active {
  background: linear-gradient(135deg, var(--eng-primary), ${theme.primaryColor}DD) !important;
  border-color: var(--eng-accent) !important;
  color: #ffffff !important;
  border-radius: var(--eng-radius-btn) !important;
}

.eng-btn-primary {
  background-color: var(--eng-primary) !important;
  border-radius: var(--eng-radius-btn) !important;
  color: #ffffff !important;
}

.eng-btn-accent {
  background-color: var(--eng-accent) !important;
  border-radius: var(--eng-radius-btn) !important;
}

.glass-panel,
.eng-auth-card {
  background: ${surfaceBg} !important;
  border-color: var(--eng-border) !important;
  border-radius: var(--eng-radius-panel) !important;
  backdrop-filter: blur(var(--eng-blur)) !important;
  -webkit-backdrop-filter: blur(var(--eng-blur)) !important;
}

@media (max-width: 767px) {
  .eng-auth-card {
    backdrop-filter: none !important;
    -webkit-backdrop-filter: none !important;
  }
}

.glass-subpanel {
  background: ${subpanelBg} !important;
  border-color: var(--eng-border) !important;
  border-radius: max(8px, calc(var(--eng-radius-panel) - 4px)) !important;
}

.eng-main-stage button,
.eng-auth-card button,
.eng-topbar button {
  border-radius: var(--eng-radius-btn);
}

${safeCustomCss}
`;
  }, [adminConfig?.uiTheme]);

  return <style id="enginora-ui-theme-runtime">{cssText}</style>;
};
