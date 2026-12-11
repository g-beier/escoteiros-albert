import merge from 'lodash.merge';

import type { MetaData } from '~/types';

type Config = {
  site?: SiteConfig;
  metadata?: MetaDataConfig;
  i18n?: I18NConfig;
  apps?: {
    blog?: AppBlogConfig;
    store?: AppStoreConfig;
  };
  ui?: unknown;
  analytics?: unknown;
  atividades?: Partial<AtividadesConfig>;
};

export interface SiteConfig {
  name: string;
  site?: string;
  base?: string;
  trailingSlash?: boolean;
  googleSiteVerificationId?: string;
}
export interface MetaDataConfig extends Omit<MetaData, 'title'> {
  title?: {
    default: string;
    template: string;
  };
}
/** Calendário das atividades de sábado (`atividades` em src/config.yaml). Datas AAAA-MM-DD, entre aspas. */
export interface AtividadesConfig {
  horario: {
    inicio: string;
    fim: string;
    /** Encerramento nos meses de `mesesInverno`. */
    fimInverno: string;
  };
  /** Meses (1–12) com encerramento antecipado. */
  mesesInverno: number[];
  /** Períodos com atividade (do primeiro ao último sábado do ano). */
  periodos: { inicio: string; fim: string }[];
  /** Sábados sem atividade dentro de um período. */
  semAtividade: string[];
}

export interface I18NConfig {
  language: string;
  textDirection: string;
  dateFormatter?: Intl.DateTimeFormat;
}
export interface AppStoreConfig {
  isEnabled: boolean;
  itemsPerPage: number;
  product: {
    isEnabled: boolean;
    permalink: string;
    robots: {
      index: boolean;
      follow: boolean;
    };
  };
  list: {
    isEnabled: boolean;
    pathname: string;
    robots: {
      index: boolean;
      follow: boolean;
    };
  };
}
export interface AppBlogConfig {
  isEnabled: boolean;
  postsPerPage: number;
  isRelatedPostsEnabled: boolean;
  relatedPostsCount: number;
  post: {
    isEnabled: boolean;
    permalink: string;
    robots: {
      index: boolean;
      follow: boolean;
    };
  };
  list: {
    isEnabled: boolean;
    pathname: string;
    robots: {
      index: boolean;
      follow: boolean;
    };
  };
  category: {
    isEnabled: boolean;
    pathname: string;
    robots: {
      index: boolean;
      follow: boolean;
    };
  };
  tag: {
    isEnabled: boolean;
    pathname: string;
    robots: {
      index: boolean;
      follow: boolean;
    };
  };
}
export interface AnalyticsConfig {
  vendors: {
    googleAnalytics: {
      id?: string;
      partytown?: boolean;
    };
  };
}

export interface UIConfig {}

const DEFAULT_SITE_NAME = 'Website';

const getSite = (config: Config) => {
  const _default = {
    name: DEFAULT_SITE_NAME,
    site: undefined,
    base: '/',
    trailingSlash: false,

    googleSiteVerificationId: '',
  };

  return merge({}, _default, config?.site ?? {}) as SiteConfig;
};

const getMetadata = (config: Config) => {
  const siteConfig = getSite(config);

  const _default = {
    title: {
      default: siteConfig?.name || DEFAULT_SITE_NAME,
      template: '%s',
    },
    description: '',
    robots: {
      index: false,
      follow: false,
    },
    openGraph: {
      type: 'website',
    },
  };

  return merge({}, _default, config?.metadata ?? {}) as MetaDataConfig;
};

const getI18N = (config: Config) => {
  const _default = {
    language: 'en',
    textDirection: 'ltr',
  };

  const value = merge({}, _default, config?.i18n ?? {});

  return value as I18NConfig;
};

const getAppBlog = (config: Config) => {
  const _default = {
    isEnabled: false,
    postsPerPage: 6,
    isRelatedPostsEnabled: false,
    relatedPostsCount: 4,
    post: {
      isEnabled: true,
      permalink: '/blog/%slug%',
      robots: {
        index: true,
        follow: true,
      },
    },
    list: {
      isEnabled: true,
      pathname: 'blog',
      robots: {
        index: true,
        follow: true,
      },
    },
    category: {
      isEnabled: true,
      pathname: 'category',
      robots: {
        index: true,
        follow: true,
      },
    },
    tag: {
      isEnabled: true,
      pathname: 'tag',
      robots: {
        index: false,
        follow: true,
      },
    },
  };

  return merge({}, _default, config?.apps?.blog ?? {}) as AppBlogConfig;
};
const getAppStore = (config: Config) => {
  const _default = {
    isEnabled: false,
    itemsPerPage: 6,

    product: {
      isEnabled: true,
      permalink: '/store/%slug%',
      robots: {
        index: true,
        follow: true,
      },
    },
    list: {
      isEnabled: true,
      pathname: 'store',
      robots: {
        index: true,
        follow: true,
      },
    },
  };

  return merge({}, _default, config?.apps?.store ?? {}) as AppStoreConfig;
};

const getUI = (config: Config) => {
  const _default = {
    theme: 'system',
  };

  return merge({}, _default, config?.ui ?? {});
};

const getAnalytics = (config: Config) => {
  const _default = {
    vendors: {
      googleAnalytics: {
        id: undefined,
        partytown: true,
      },
    },
  };

  return merge({}, _default, config?.analytics ?? {}) as AnalyticsConfig;
};

const getAtividades = (config: Config) => {
  const _default: AtividadesConfig = {
    horario: { inicio: '13h30', fim: '18h', fimInverno: '17h30' },
    mesesInverno: [],
    periodos: [],
    semAtividade: [],
  };
  const merged = merge({}, _default, config?.atividades ?? {}) as AtividadesConfig;
  // YAML sem aspas transforma datas em Date: normaliza para AAAA-MM-DD.
  const iso = (d: unknown) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d));
  return {
    ...merged,
    periodos: merged.periodos.map((p) => ({ inicio: iso(p.inicio), fim: iso(p.fim) })),
    semAtividade: merged.semAtividade.map(iso),
  };
};

export default (config: Config) => ({
  SITE: getSite(config),
  I18N: getI18N(config),
  METADATA: getMetadata(config),
  APP_BLOG: getAppBlog(config),
  APP_STORE: getAppStore(config),
  UI: getUI(config),
  ANALYTICS: getAnalytics(config),
  ATIVIDADES: getAtividades(config),
});
