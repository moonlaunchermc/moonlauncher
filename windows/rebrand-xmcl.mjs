import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateMoonAssets } from '../scripts/generate-moon-assets.mjs';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const xmclRoot = path.resolve(process.argv[2] || '');
if (!process.argv[2]) throw new Error('Pass the checked-out XMCL source directory.');
const releaseTag = process.argv[3] || 'windows-v2.1.0-beta.4';
const appVersion = releaseTag.replace(/^(?:windows|linux)-v/, '');
if (!/^\d+\.\d+\.\d+(?:-beta\.\d+)?$/.test(appVersion)) throw new Error(`Invalid Windows release tag: ${releaseTag}`);

async function replaceOnce(file, before, after) {
  const source = await readFile(file, 'utf8');
  if (!source.includes(before) || source.indexOf(before) !== source.lastIndexOf(before)) {
    throw new Error(`Expected one branding anchor in ${file}: ${before}`);
  }
  await writeFile(file, source.replace(before, after));
}

async function rebrandTextFiles(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      await rebrandTextFiles(file);
    } else if (/\.(html|json|ts|vue)$/.test(entry.name)) {
      const source = await readFile(file, 'utf8');
      const branded = source
        .replaceAll('X Minecraft Launcher', 'Moon Launcher')
        .replaceAll('>XMCL<', '>Moon<')
        .replaceAll('"XMCL"', '"Moon"')
        .replaceAll("'XMCL'", "'Moon'")
        .replaceAll('logo.webp', 'moon-logo.png');
      if (branded !== source) await writeFile(file, branded);
    }
  }
}

async function removeClientTitles(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      await removeClientTitles(file);
    } else if (/\.(html|json|ts|vue)$/.test(entry.name)) {
      const source = await readFile(file, 'utf8');
      const withoutClientTitles = source
        .replaceAll('"Client"', '""')
        .replaceAll('"Clients"', '""')
        .replaceAll("'Client'", "''")
        .replaceAll("'Clients'", "''")
        .replaceAll('>Client<', '><')
        .replaceAll('>Clients<', '><');
      if (withoutClientTitles !== source) await writeFile(file, withoutClientTitles);
    }
  }
}

const electronApp = path.join(xmclRoot, 'xmcl-electron-app');
const renderer = path.join(xmclRoot, 'xmcl-keystone-ui');
const builderConfig = path.join(electronApp, 'build/electron-builder.config.ts');
await replaceOnce(builderConfig, "productName: 'XMCL',", "productName: 'Moon Launcher',");
await replaceOnce(builderConfig, "appId: 'xmcl',", "appId: 'id.noom.launcher.windows',");
await replaceOnce(builderConfig, "name: 'XMCL',", "name: 'Moon Launcher',");
await replaceOnce(builderConfig, "schemes: ['xmcl'],", "schemes: ['noom'],");
await replaceOnce(builderConfig, `publish: [{
    provider: 'github',
    owner: 'voxelum',
    repo: 'x-minecraft-launcher',
  }],`, `publish: [{
    provider: 'github',
    owner: 'moonlaunchermc',
    repo: 'moonlauncher',
  }],`);
await replaceOnce(builderConfig, "artifactName: 'xmcl-${version}-${platform}-${arch}.${ext}',", "artifactName: 'MoonLauncher-v${version}-${arch}.${ext}',");
await replaceOnce(builderConfig, "icon: 'icons/dark.ico',", "icon: 'icons/moon.ico',");
await replaceOnce(builderConfig, `  extraResources: [{
    from: 'main/agent-documents',
    to: 'agent-documents',
    filter: ['**/*.md'],
  }],`, `  extraResources: [{
    from: 'main/agent-documents',
    to: 'agent-documents',
    filter: ['**/*.md'],
  }, {
    from: 'build/Moon-Third-Party-Notices.txt',
    to: 'Moon-Third-Party-Notices.txt',
  }],`);
await replaceOnce(builderConfig, `target: [
      {
        target: 'zip',
        arch: [
          'x64',
          'ia32',
        ],
      },
      'appx',
    ],`, `target: [{
      target: 'nsis',
        arch: ['x64', 'ia32'],
    }],`);
await replaceOnce(builderConfig, `  linux: {
    executableName: 'xmcl',
    electronLanguages: ['en-US'],
    desktop: {
      entry: {
        MimeType: 'x-scheme-handler/xmcl',
        StartupWMClass: 'xmcl',
      },
    },
    category: 'Game',
    icon: 'icons/dark.icns',
    artifactName: 'xmcl-\${version}-\${arch}.\${ext}',
    target: [
      { target: 'deb', arch: ['x64', 'arm64'] },
      { target: 'rpm', arch: ['x64', 'arm64'] },
      { target: 'AppImage', arch: ['x64', 'arm64'] },
      { target: 'tar.xz', arch: ['x64', 'arm64'] },
      { target: 'pacman', arch: ['x64', 'arm64'] },
    ],
  },`, `  linux: {
    executableName: 'moon-launcher',
    electronLanguages: ['en-US'],
    desktop: {
      entry: {
        MimeType: 'x-scheme-handler/noom',
        StartupWMClass: 'moon-launcher',
      },
    },
    category: 'Game',
    icon: 'icons/moon-256.png',
    artifactName: 'MoonLauncher-v\${version}-\${arch}.\${ext}',
    target: [{ target: 'AppImage', arch: ['x64', 'ia32'] }],
  },`);

const appPackagePath = path.join(electronApp, 'package.json');
const uiPackagePath = path.join(renderer, 'package.json');
await removeClientTitles(renderer);
const uiPackage = JSON.parse(await readFile(uiPackagePath, 'utf8'));
await writeFile(uiPackagePath, `${JSON.stringify(uiPackage, null, 4)}\n`);
const appPackage = JSON.parse(await readFile(appPackagePath, 'utf8'));
appPackage.version = appVersion;
await writeFile(appPackagePath, `${JSON.stringify(appPackage, null, 4)}\n`);

await replaceOnce(
  path.join(renderer, 'src/index.html'),
  '<title>X Minecraft Launcher</title>',
  '<title>Moon Launcher</title>',
);
await replaceOnce(
  path.join(renderer, 'src/index.html'),
  '<title>Moon Launcher</title>',
  '<title>Moon Launcher</title>\n    <link rel="icon" type="image/png" href="./assets/moon-logo.png">',
);
const loginForm = path.join(renderer, 'src/components/UserLoginForm.vue');
const homeView = path.join(renderer, 'src/views/Home.vue');
const modView = path.join(renderer, 'src/views/Mod.vue');
const sidebarView = path.join(renderer, 'src/views/AppSideBarClassic.vue');
const marketListHeader = path.join(renderer, 'src/components/MarketListHeader.vue');
const resourcePackView = path.join(renderer, 'src/views/ResourcePack.vue');
const shaderPackView = path.join(renderer, 'src/views/ShaderPack.vue');
const storeEntryView = path.join(renderer, 'src/views/StoreEntry.vue');
const instanceItemView = path.join(renderer, 'src/views/AppSideBarInstanceItem.vue');
const instanceGroupItemView = path.join(renderer, 'src/views/AppSideBarGroupItem.vue');
const downloadController = path.join(xmclRoot, 'xmcl-runtime/network/BmclDownloadController.ts');
const vuetifyConfig = path.join(renderer, 'src/vuetify.ts');
const searchModel = path.join(renderer, 'src/composables/search.ts');
await replaceOnce(
  resourcePackView,
  '<MarketBase\n    :items="items"',
  '<MarketBase\n    :hide-right="source === \'remote\'"\n    :items="items"',
);
await replaceOnce(
  shaderPackView,
  '<MarketBase\n    :items="all"',
  '<MarketBase\n    :hide-right="source === \'remote\'"\n    :items="all"',
);
await replaceOnce(
  storeEntryView,
  'class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-6 pb-20"',
  'class="moon-store-results grid grid-cols-1 gap-2 pb-20"',
);
await replaceOnce(
  storeEntryView,
  '</style>',
  `</style>
<style>
.store-entry .moon-store-results [data-testid="store-project-card"] {
  min-height: 88px;
  max-height: 112px;
  flex-direction: row;
  align-items: center;
  border-radius: 12px;
}

.store-entry .moon-store-results .explore-card__media {
  width: 48px;
  min-width: 48px;
  height: 48px;
  margin-left: 12px;
  flex: none;
  aspect-ratio: 1;
  border-radius: 8px;
}

.store-entry .moon-store-results .explore-card__media > div {
  display: none;
}

.store-entry .moon-store-results .explore-card__content {
  display: grid;
  min-width: 0;
  flex: 1;
  grid-template-columns: minmax(0, 1fr) auto;
  grid-template-rows: auto auto;
  gap: 4px 14px;
  padding: 9px 12px;
}

.store-entry .moon-store-results .explore-card__content > div:first-child {
  grid-column: 1;
  grid-row: 1;
}

.store-entry .moon-store-results .explore-card__content > p {
  grid-column: 1;
  grid-row: 2;
  height: auto;
  margin: 0;
}

.store-entry .moon-store-results .explore-card__avatar {
  display: none;
}

.store-entry .moon-store-results .explore-card__stats {
  grid-column: 2;
  grid-row: 1 / 3;
  min-width: 140px;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  gap: 7px;
  margin: 0;
  padding: 0 0 0 14px;
  border-top: 0;
  border-left: 1px solid rgba(128, 128, 128, 0.18);
}

@media (max-width: 700px) {
  .store-entry .moon-store-results [data-testid="store-project-card"] {
    min-height: 80px;
    max-height: none;
  }

  .store-entry .moon-store-results .explore-card__media {
    width: 42px;
    min-width: 42px;
    height: 42px;
    margin-left: 9px;
  }

  .store-entry .moon-store-results .explore-card__content {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto auto auto;
    gap: 4px;
    padding: 8px 9px;
  }

  .store-entry .moon-store-results .explore-card__stats {
    grid-column: 1;
    grid-row: 3;
    flex-direction: row;
    justify-content: flex-start;
    gap: 14px;
    padding: 2px 0 0;
    border-top: 0;
    border-left: 0;
  }
}
</style>`,
);
await replaceOnce(
  vuetifyConfig,
  "primary: '#4caf50',\n          accent: '#00e676',",
  "primary: '#79cba4',\n          accent: '#f2b56b',",
);
await replaceOnce(
  homeView,
  "import HomeCriticalError from './HomeCriticalError.vue'",
  "import moonLogo from '@/assets/moon-logo.png'\nimport moonHero from '@/assets/moon-indonesia-background.svg'\nimport HomeCriticalError from './HomeCriticalError.vue'",
);
await replaceOnce(homeView, "import HomeGrid from './HomeGrid.vue'\n", '');
await replaceOnce(
  homeView,
  `  <div
    ref="scrollElement"
    class="select-none"
    :class="{ 'h-full': isFocus }"`,
  `  <div
    ref="scrollElement"
    class="moon-home-background select-none"
    :style="{ '--moon-indonesia-background': 'url(' + moonHero + ')' }"
    :class="{ 'h-full': isFocus }"`,
);
await replaceOnce(
  loginForm,
  `    <UserLoginAuthoritySelect
      v-model="authority"`,
  `    <div class="mb-4 grid grid-cols-2 gap-2" data-testid="quick-login-providers">
      <v-btn
        data-testid="quick-login-microsoft"
        :variant="authority === AUTHORITY_MICROSOFT ? 'flat' : 'tonal'"
        :color="authority === AUTHORITY_MICROSOFT ? 'primary' : undefined"
        @click="chooseQuickAuthority(AUTHORITY_MICROSOFT)"
      >
        <v-icon start size="17">xmcl:microsoft</v-icon>
        Microsoft
      </v-btn>
      <v-btn
        data-testid="quick-login-offline"
        :variant="authority === AUTHORITY_DEV ? 'flat' : 'tonal'"
        :color="authority === AUTHORITY_DEV ? 'primary' : undefined"
        @click="chooseQuickAuthority(AUTHORITY_DEV)"
      >
        <v-icon start size="17">person</v-icon>
        {{ t('userServices.offline.name') }}
      </v-btn>
      <v-btn
        data-testid="quick-login-elyby"
        :variant="authority.includes('ely.by') ? 'flat' : 'tonal'"
        :color="authority.includes('ely.by') ? 'primary' : undefined"
        :loading="isAddingYggdrasil"
        @click="chooseElyBy"
      >
        <v-icon start size="17">public</v-icon>
        Ely.by
      </v-btn>
      <v-btn
        data-testid="quick-login-littleskin"
        :variant="authority.includes('littleskin.cn') ? 'flat' : 'tonal'"
        :color="authority.includes('littleskin.cn') ? 'primary' : undefined"
        :loading="isAddingYggdrasil"
        @click="chooseLittleSkin"
      >
        <v-icon start size="17">face</v-icon>
        LittleSkin
      </v-btn>
    </div>
    <v-alert v-if="quickAuthError" type="warning" density="compact" variant="tonal" class="mb-3">
      {{ quickAuthError }}
    </v-alert>
    <UserLoginAuthoritySelect
      v-model="authority"`,
);
await replaceOnce(
  loginForm,
  'const { login, abortLogin, on } = useService(UserServiceKey)',
  'const { login, abortLogin, on, addYggdrasilService } = useService(UserServiceKey)',
);
await replaceOnce(
  homeView,
  '          <HomeGrid />',
  `          <section class="moon-hero mb-6" data-testid="moon-hero">
            <img class="moon-hero__art" :src="moonHero" alt="" />
            <div class="moon-hero__content">
              <div class="moon-hero__brandline">
                <img class="moon-hero__logo" :src="moonLogo" alt="" />
                <div>
                  <div class="moon-hero__wordmark">MOON LAUNCHER</div>
                  <div class="moon-hero__caption">MINECRAFT JAVA EDITION</div>
                </div>
              </div>
              <div class="moon-hero__eyebrow"><v-icon size="15">nightlight</v-icon> YOUR WORLD, READY TO PLAY</div>
              <h1>{{ instance.name || ('Minecraft ' + instance.runtime.minecraft) }}</h1>
              <div class="moon-hero__status">
                <span class="moon-hero__status-dot" />
                <span>{{ instance.runtime.minecraft || 'Minecraft Java' }}</span>
                <span class="moon-hero__separator">/</span>
                <span>{{ t('instance.name', 1) }}</span>
              </div>
              <v-btn data-testid="moon-play" color="primary" size="large" variant="flat" class="moon-hero__play mt-5" @click="onLaunchClick()">
                <v-icon start>play_arrow</v-icon>
                {{ launchText }}
              </v-btn>
            </div>
          </section>
          <section class="moon-quick-access mx-3 mb-8 grid gap-4" data-testid="moon-quick-access">
            <div class="moon-quick-access__group">
              <h2 class="moon-quick-access__heading">
                <span class="moon-quick-access__index">01</span>
                <v-icon class="moon-section-icon" size="18">explore</v-icon>
                {{ t('store.discover') }}
              </h2>
              <div class="moon-quick-access__grid">
                <v-btn
                  v-for="action in downloadActions"
                  :key="action.id"
                  :data-testid="\`moon-download-\${action.id}\`"
                  :to="action.to"
                  block
                  variant="tonal"
                  color="primary"
                  class="moon-action-button min-h-12 justify-start text-left"
                >
                  <v-icon start class="moon-action-button__icon">{{ action.icon }}</v-icon>
                  {{ action.label }}
                </v-btn>
              </div>
            </div>
            <div class="moon-quick-access__group">
              <h2 class="moon-quick-access__heading">
                <span class="moon-quick-access__index">02</span>
                <v-icon class="moon-section-icon" size="18">tune</v-icon>
                {{ t('shared.manage') }}
              </h2>
              <div class="moon-quick-access__grid">
                <v-btn
                  v-for="action in manageActions"
                  :key="action.id"
                  :data-testid="\`moon-manage-\${action.id}\`"
                  :to="action.to"
                  block
                  variant="outlined"
                  class="moon-action-button min-h-12 justify-start text-left"
                >
                  <v-icon start class="moon-action-button__icon">{{ action.icon }}</v-icon>
                  {{ action.label }}
                </v-btn>
                <v-btn
                  data-testid="moon-import-modpack"
                  block
                  variant="outlined"
                  class="moon-action-button min-h-12 justify-start text-left"
                  :loading="importingModpack"
                  @click="importModpack"
                >
                  <v-icon start class="moon-action-button__icon">drive_folder_upload</v-icon>
                  {{ t('instance.installModpack') }}
                </v-btn>
              </div>
            </div>
          </section>`,
);
await rebrandTextFiles(path.join(renderer, 'src'));
await rebrandTextFiles(path.join(renderer, 'locales'));
await replaceOnce(
  sidebarView,
  "import PlayerAvatar from '@/components/PlayerAvatar.vue'",
  "import moonLogo from '@/assets/moon-logo.png'\nimport PlayerAvatar from '@/components/PlayerAvatar.vue'",
);
await replaceOnce(
  sidebarView,
  `    <div v-roving-tabindex role="group" class="sidebar__section">
      <button
        v-shared-tooltip.right="() => t('shared.back')"`,
  `    <div class="moon-sidebar-brand" aria-label="Moon Launcher">
      <img :src="moonLogo" alt="" />
      <span class="moon-sidebar-brand__name">MOON</span>
      <span class="moon-sidebar-brand__subtitle">Minecraft Launcher</span>
    </div>
    <div v-roving-tabindex role="group" class="sidebar__section">
      <button
        v-shared-tooltip.right="() => t('shared.back')"`,
);
await replaceOnce(
  sidebarView,
  `        <PlayerAvatar
          class="overflow-hidden rounded-full"
          :src="gameProfile?.textures?.SKIN?.url"
          :dimension="32"
        />
      </AppSideBarItem>`,
  `        <PlayerAvatar
          class="overflow-hidden rounded-full"
          :src="gameProfile?.textures?.SKIN?.url"
          :dimension="32"
        />
        <span class="moon-sidebar-label">{{ t('myStuff') }}</span>
      </AppSideBarItem>`,
);
await replaceOnce(
  sidebarView,
  `        <v-icon class="sidebar-item__icon" :size="28">
          store
        </v-icon>
      </AppSideBarItem>`,
  `        <v-icon class="sidebar-item__icon" :size="28">
          store
        </v-icon>
        <span class="moon-sidebar-label">{{ t('store.name', 2) }}</span>
      </AppSideBarItem>`,
);
await replaceOnce(
  sidebarView,
  `        <v-icon v-else class="sidebar-item__icon" :size="23">
          smart_toy
        </v-icon>
      </AppSideBarItem>`,
  `        <v-icon v-else class="sidebar-item__icon" :size="23">
          smart_toy
        </v-icon>
        <span class="moon-sidebar-label">{{ t('agent.title') }}</span>
      </AppSideBarItem>`,
);
await replaceOnce(
  sidebarView,
  `        <v-icon class="sidebar-item__icon" :size="23">
          hub
        </v-icon>
      </AppSideBarItem>`,
  `        <v-icon class="sidebar-item__icon" :size="23">
          hub
        </v-icon>
        <span class="moon-sidebar-label">{{ t('multiplayer.togetherName') }}</span>
      </AppSideBarItem>`,
);
await replaceOnce(
  sidebarView,
  `          <v-icon class="sidebar-item__icon">
            settings
          </v-icon>
        </v-badge>
      </AppSideBarItem>`,
  `          <v-icon class="sidebar-item__icon">
            settings
          </v-icon>
        </v-badge>
        <span class="moon-sidebar-label">{{ t('setting.name', 2) }}</span>
      </AppSideBarItem>`,
);
await replaceOnce(
  sidebarView,
  `        <v-icon :size="18">
          arrow_back
        </v-icon>
      </button>`,
  `        <v-icon :size="18">
          arrow_back
        </v-icon>
        <span class="moon-sidebar-label">{{ t('shared.back') }}</span>
      </button>`,
);
await replaceOnce(
  sidebarView,
  `    <div v-roving-tabindex role="group" class="flex flex-row items-center flex-grow-0">
      <v-btn
        v-shared-tooltip.bottom="t('shared.back')"`,
  `    <div v-roving-tabindex role="group" class="flex flex-row items-center flex-grow-0">
      <div class="moon-sidebar-brand moon-sidebar-brand--horizontal" aria-label="Moon Launcher">
        <img :src="moonLogo" alt="" />
        <span>MOON</span>
      </div>
      <v-btn
        v-shared-tooltip.bottom="t('shared.back')"`,
);
await replaceOnce(
  sidebarView,
  '</style>',
  `.moon-sidebar-brand {
  display: flex;
  flex: none;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  margin: 3px auto 10px;
  color: rgba(var(--v-theme-on-surface), 0.82);
  font-size: 9px;
  font-weight: 800;
}

.moon-sidebar-brand img {
  width: 34px;
  height: 34px;
  border: 1px solid rgba(var(--v-theme-on-surface), 0.12);
  border-radius: 9px;
}

.moon-sidebar-brand--horizontal {
  flex-direction: row;
  gap: 7px;
  margin: 0 8px 0 2px;
  font-size: 10px;
}

.moon-sidebar-brand--horizontal img {
  width: 28px;
  height: 28px;
}

.sidebar {
  min-width: 220px;
  width: 220px;
  padding: 12px 10px;
  border-radius: 0 14px 14px 0;
}

.sidebar__section {
  align-items: stretch;
  padding: 0;
  gap: 2px;
}

.sidebar__instances {
  padding: 4px 0;
}

.sidebar__divider {
  margin: 8px 8px;
  height: 1px;
}

.sidebar-back-btn {
  width: 100%;
  height: 38px;
  justify-content: flex-start;
  gap: 11px;
  margin: 0 0 8px;
  padding: 0 12px;
}

.moon-sidebar-brand {
  display: grid;
  grid-template-columns: 38px 1fr;
  grid-template-rows: 20px 16px;
  width: 100%;
  align-items: center;
  justify-items: start;
  column-gap: 10px;
  row-gap: 0;
  margin: 0 0 14px;
  padding: 2px 10px;
  font-size: 12px;
}

.moon-sidebar-brand--horizontal {
  display: flex;
  width: auto;
  grid-template-columns: none;
  grid-template-rows: none;
  padding: 0;
}

.moon-sidebar-brand--horizontal img {
  grid-row: auto;
}

.moon-sidebar-brand img {
  grid-row: 1 / 3;
  width: 36px;
  height: 36px;
  border-radius: 10px;
}

.moon-sidebar-brand__name {
  align-self: end;
  font-size: 13px;
  line-height: 16px;
}

.moon-sidebar-brand__subtitle {
  align-self: start;
  color: rgba(var(--v-theme-on-surface), 0.58);
  font-size: 10px;
  font-weight: 500;
  line-height: 14px;
}

.moon-sidebar-heading {
  padding: 7px 12px 4px;
  color: rgba(var(--v-theme-on-surface), 0.54);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.sidebar :deep(.sidebar-item) {
  width: 100%;
  height: 40px;
  margin: 2px 0;
}

.sidebar :deep(.sidebar-item__content) {
  width: 100%;
  height: 40px;
  justify-content: flex-start;
  gap: 11px;
  padding: 0 12px;
  border-radius: 9px;
}

.sidebar :deep(.sidebar-item__icon) {
  display: inline-flex;
  flex: none;
  width: 21px;
  height: 21px;
  border-radius: 0;
  background: transparent;
  color: rgba(var(--v-theme-on-surface), 0.76);
}

.sidebar :deep(.sidebar-item.router-link-active .sidebar-item__icon),
.sidebar :deep(.sidebar-item--active .sidebar-item__icon),
.sidebar :deep(.sidebar-item:hover .sidebar-item__icon) {
  background: transparent;
  color: inherit;
}

.moon-sidebar-label {
  overflow: hidden;
  color: inherit;
  font-size: 13px;
  font-weight: 550;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sidebar :deep(.sidebar-instance-wrapper) {
  height: 44px;
  justify-content: stretch;
}

.sidebar :deep(.sidebar-instance) {
  width: 100%;
  height: 40px;
}

.sidebar :deep(.sidebar-instance__content) {
  width: 100%;
  height: 40px;
  justify-content: flex-start;
  gap: 10px;
  padding: 0 8px;
  border-radius: 9px;
}

.sidebar :deep(.sidebar-instance__image) {
  flex: none;
  width: 26px !important;
  height: 26px !important;
  border-radius: 6px;
}

.sidebar :deep(.sidebar-instance__name) {
  overflow: hidden;
  color: rgba(var(--v-theme-on-surface), 0.82);
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sidebar :deep(.sidebar-instance--active .sidebar-instance__content) {
  background: rgba(var(--v-theme-primary), 0.16);
  box-shadow: none;
}

.sidebar :deep(.sidebar-group-wrapper--expanded) {
  width: 100%;
  align-self: stretch;
  border-radius: 10px;
}

.sidebar :deep(.sidebar-group) {
  justify-content: flex-start;
  height: 40px;
  gap: 10px;
  padding: 0 8px;
}

.sidebar :deep(.sidebar-group__content) {
  display: flex;
  flex: none;
  width: 100%;
  height: 40px;
  justify-content: flex-start;
  gap: 10px;
  padding: 0 8px;
  border-radius: 9px;
}

.sidebar :deep(.sidebar-group__name) {
  overflow: hidden;
  color: rgba(var(--v-theme-on-surface), 0.82);
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sidebar :deep(.sidebar-instances__skeleton) {
  width: 100%;
  height: 40px;
  margin: 2px 0;
}
</style>`,
);
await replaceOnce(
  sidebarView,
  `    </div>

    <div class="sidebar__divider" />

    <div
      ref="instancesScrollEl"`,
  `    </div>

    <div v-roving-tabindex role="group" class="sidebar__section sidebar__discover">
      <div class="moon-sidebar-heading">{{ t('store.discover') }}</div>
      <AppSideBarItem
        v-for="action in marketShortcuts"
        :key="action.id"
        :data-testid="\`nav-content-\${action.id}\`"
        v-shared-tooltip.right="() => action.label"
        :to="action.to"
        :aria-label="action.label"
      >
        <v-icon class="sidebar-item__icon" :size="21">{{ action.icon }}</v-icon>
        <span class="moon-sidebar-label">{{ action.label }}</span>
      </AppSideBarItem>
    </div>

    <div class="sidebar__divider" />

    <div
      ref="instancesScrollEl"`,
);
await replaceOnce(
  sidebarView,
  `      class="sidebar__instances"
    >
      <AppSideBarInstances />`,
  `      class="sidebar__instances"
    >
      <div class="moon-sidebar-heading">{{ t('instance.name', 2) }}</div>
      <AppSideBarInstances />`,
);
await replaceOnce(
  instanceItemView,
  `        />
        <span v-if="isLaunching(path)" class="sidebar-instance__status">`,
  `        />
        <span class="sidebar-instance__name">{{ name }}</span>
        <span v-if="isLaunching(path)" class="sidebar-instance__status">`,
);
await replaceOnce(
  instanceGroupItemView,
  `            folder_open
          </v-icon>
        </Transition>
      </span>`,
  `            folder_open
          </v-icon>
        </Transition>
        <span class="sidebar-group__name">{{ group.name }}</span>
      </span>`,
);
await replaceOnce(
  path.join(renderer, 'src/components/MarketBase.vue'),
  ':default-percent="30"',
  ':default-percent="36"',
);
await replaceOnce(
  path.join(renderer, 'src/components/MarketBase.vue'),
  `      flex-left
      :min-percent="minPercentage ?? 30"`,
  `      flex-left
      :visible-right="!hideRight"
      :min-percent="minPercentage ?? 30"`
);
await replaceOnce(
  path.join(renderer, 'src/components/MarketBase.vue'),
  '  minPercentage?: number\n}>()',
  '  minPercentage?: number\n  hideRight?: boolean\n}>()'
);
await replaceOnce(
  downloadController,
  `* Parallel segment count for range-split downloads.
   * @default 4`,
  `* Parallel segment count for range-split downloads.
   * @default 8`,
);
await replaceOnce(
  downloadController,
  'this.rangeConcurrency = options.rangeConcurrency ?? 4',
  'this.rangeConcurrency = options.rangeConcurrency ?? 8',
);
await replaceOnce(
  marketListHeader,
  `    <v-btn
      v-shared-tooltip="() => t('mod.denseView')"`,
  `    <v-btn
      v-if="showDensityToggle"
      v-shared-tooltip="() => t('mod.denseView')"`
);
await replaceOnce(
  marketListHeader,
  'defineProps<{',
  'withDefaults(defineProps<{'
);
await replaceOnce(
  marketListHeader,
  '  total?: number\n}>()',
  '  total?: number\n  showDensityToggle?: boolean\n}>(), {\n  showDensityToggle: true,\n})'
);
await replaceOnce(
  modView,
  `    :items="groupedItems"
    :selection-mode="isLocalView && selectionMode"`,
  `    :items="groupedItems"
    :hide-right="source === 'remote'"
    :selection-mode="isLocalView && selectionMode"`
);
await replaceOnce(
  modView,
  `        :total="!isLocalView ? totalAvailable : undefined"
      >`,
  `        :total="!isLocalView ? totalAvailable : undefined"
        :show-density-toggle="source !== 'remote'"
      >`
);
await replaceOnce(
  modView,
  `      >
        <v-btn
          v-if="isLocalView"`,
  `      >
        <v-chip
          v-if="source === 'remote' && runtime.minecraft"
          data-testid="mod-download-target"
          label
          size="small"
          variant="tonal"
        >
          <v-icon start size="small">sports_esports</v-icon>
          {{ runtime.minecraft }}
          <span v-if="modLoader"> · {{ modLoader }}</span>
        </v-chip>
        <v-btn
          v-if="isLocalView"`
);
await replaceOnce(
  modView,
  `          v-if="!isLocalView"
          v-shared-tooltip="() => groupInstalled`,
  `          v-if="source !== 'remote'"
          v-shared-tooltip="() => groupInstalled`
);
await replaceOnce(
  modView,
  `      <MarketFilterPanel
        :curseforge-category="curseforgeCategory"`,
  `      <MarketFilterPanel
        v-if="source !== 'remote'"
        :curseforge-category="curseforgeCategory"`
);
await replaceOnce(
  sidebarView,
  `      <v-divider vertical class="mx-2 h-6" />
    </div>

    <div class="flex-grow-1 overflow-hidden h-full flex items-center relative"`,
  `      <v-menu location="bottom start">
        <template #activator="{ props: marketMenuProps }">
          <v-btn
            v-bind="marketMenuProps"
            data-testid="nav-content-menu"
            v-shared-tooltip.bottom="t('store.discover')"
            icon
            :aria-label="t('store.discover')"
            class="non-moveable mr-1"
          >
            <v-icon>apps</v-icon>
          </v-btn>
        </template>
        <v-list density="compact" min-width="230">
          <v-list-item
            v-for="action in marketShortcuts"
            :key="action.id"
            :data-testid="\`nav-content-\${action.id}\`"
            :to="action.to"
            :title="action.label"
          >
            <template #prepend><v-icon>{{ action.icon }}</v-icon></template>
          </v-list-item>
        </v-list>
      </v-menu>
      <v-divider vertical class="mx-2 h-6" />
    </div>

    <div class="flex-grow-1 overflow-hidden h-full flex items-center relative"`,
);
await replaceOnce(
  homeView,
  `const { show } = useDialog('HomeDropModpackDialog')`,
  `const { show } = useDialog('HomeDropModpackDialog')

const downloadActions = computed(() => [
  { id: 'mods', label: t('modrinth.projectType.mod'), icon: 'extension', to: { path: '/mods', query: { source: 'remote' } } },
  { id: 'modpacks', label: t('modrinth.projectType.modpack'), icon: 'inventory_2', to: '/store' },
  { id: 'resourcepacks', label: t('modrinth.projectType.resourcepack'), icon: 'palette', to: { path: '/resourcepacks', query: { source: 'remote' } } },
  { id: 'shaders', label: t('modrinth.projectType.shader'), icon: 'flare', to: { path: '/shaderpacks', query: { source: 'remote' } } },
  { id: 'datapacks', label: t('modrinth.projectType.datapack'), icon: 'data_object', to: { path: '/save', query: { source: 'remote', modrinthCategories: 'datapack' } } },
])

const manageActions = computed(() => [
  { id: 'mods', label: t('shared.manage') + ' ' + t('modrinth.projectType.mod'), icon: 'folder_open', to: { path: '/mods', query: { source: 'local' } } },
  { id: 'resourcepacks', label: t('shared.manage') + ' ' + t('modrinth.projectType.resourcepack'), icon: 'palette', to: { path: '/resourcepacks', query: { source: 'local' } } },
  { id: 'shaders', label: t('shared.manage') + ' ' + t('modrinth.projectType.shader'), icon: 'tune', to: { path: '/shaderpacks', query: { source: 'local' } } },
  { id: 'worlds', label: t('shared.manage') + ' ' + t('save.name', 2), icon: 'public', to: { path: '/save', query: { source: 'local' } } },
])

const importingModpack = ref(false)
async function importModpack() {
  if (importingModpack.value) return
  importingModpack.value = true
  try {
    const result = await windowController.showOpenDialog({
      properties: ['openFile'],
      filters: [{ name: 'Modpack', extensions: ['mrpack', 'zip'] }],
    })
    const file = result.canceled ? undefined : result.filePaths[0]
    if (file) show(file)
  } catch (error) {
    console.error('Failed to select a modpack file', error)
  } finally {
    importingModpack.value = false
  }
}`,
);
await replaceOnce(
  sidebarView,
  `const settingsAriaLabel = computed(() => t('setting.name', 2))`,
  `const settingsAriaLabel = computed(() => t('setting.name', 2))
const marketShortcuts = computed(() => [
    { id: 'mods', label: t('modrinth.projectType.mod'), icon: 'extension', to: '/mods?source=remote' },
  { id: 'modpacks', label: t('modrinth.projectType.modpack'), icon: 'inventory_2', to: '/store' },
    { id: 'resourcepacks', label: t('modrinth.projectType.resourcepack'), icon: 'palette', to: '/resourcepacks?source=remote' },
    { id: 'shaders', label: t('modrinth.projectType.shader'), icon: 'flare', to: '/shaderpacks?source=remote' },
    { id: 'datapacks', label: t('modrinth.projectType.datapack'), icon: 'data_object', to: '/save?source=remote&modrinthCategories=datapack' },
])`,
);
await replaceOnce(
  homeView,
  '</script>',
  `</script>
<style>
.moon-home-background {
  position: relative;
  isolation: isolate;
  min-height: 100%;
  background-color: #101916;
  background-image:
    linear-gradient(180deg, rgba(7, 14, 12, 0.62), rgba(7, 14, 12, 0.82)),
    var(--moon-indonesia-background);
  background-position: center;
  background-repeat: no-repeat;
  background-size: cover;
  background-attachment: fixed;
}

.moon-hero {
  position: relative;
  isolation: isolate;
  display: flex;
  width: calc(100% + 24px);
  min-height: clamp(420px, 72vh, 720px);
  align-items: center;
  overflow: hidden;
  margin-left: -12px;
  border-bottom: 1px solid rgba(var(--v-theme-on-surface), 0.16);
  background: #151d1b;
}

.moon-hero__art {
  position: absolute;
  inset: 0;
  z-index: -2;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center 44%;
  filter: saturate(0.9) contrast(1.04);
}

.moon-hero::after {
  position: absolute;
  inset: 0;
  z-index: -1;
  content: '';
  background: linear-gradient(90deg, rgba(13, 19, 18, 0.97) 0%, rgba(13, 19, 18, 0.82) 48%, rgba(13, 19, 18, 0.12) 100%);
}

.moon-hero__content {
  display: flex;
  width: min(660px, 78%);
  flex-direction: column;
  align-items: flex-start;
  padding: 32px 40px;
  color: #f3f4ec;
}

.moon-hero__brandline {
  display: flex;
  align-items: center;
  gap: 12px;
}

.moon-hero__logo {
  width: 52px;
  height: 52px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  border-radius: 10px;
  object-fit: cover;
}

.moon-hero__wordmark {
  font-size: 12px;
  font-weight: 800;
  line-height: 1.4;
}

.moon-hero__caption {
  color: rgba(243, 244, 236, 0.66);
  font-size: 10px;
  line-height: 1.5;
}

.moon-hero__eyebrow {
  display: flex;
  align-items: center;
  gap: 7px;
  margin-top: 24px;
  color: #f2b56b;
  font-size: 11px;
  font-weight: 700;
}

.moon-hero h1 {
  margin: 10px 0 8px;
  color: #f3f4ec;
  font-size: 36px;
  font-weight: 750;
  line-height: 1.12;
  overflow-wrap: anywhere;
}

.moon-hero__status {
  display: flex;
  align-items: center;
  gap: 9px;
  color: rgba(243, 244, 236, 0.72);
  font-size: 12px;
}

.moon-hero__status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #c5ee58;
  box-shadow: 0 0 10px rgba(197, 238, 88, 0.6);
}

.moon-hero__separator {
  opacity: 0.5;
}

.moon-hero__play {
  min-width: 174px;
  min-height: 50px;
  border-radius: 6px;
  font-weight: 750;
}

.moon-quick-access {
  width: min(1120px, calc(100% - 24px));
  margin-inline: auto;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.moon-quick-access__group {
  min-width: 0;
  padding: 18px;
  border: 1px solid rgba(var(--v-theme-on-surface), 0.12);
  border-radius: 8px;
  background: rgba(var(--v-theme-surface), 0.56);
}

.moon-quick-access__heading {
  display: flex;
  align-items: center;
  gap: 9px;
  margin: 0 0 13px;
  font-size: 13px;
  font-weight: 700;
}

.moon-quick-access__index {
  color: rgb(var(--v-theme-primary));
  font-size: 10px;
  font-variant-numeric: tabular-nums;
}

.moon-section-icon {
  display: grid;
  width: 32px;
  height: 32px;
  border-radius: 8px;
  background: rgba(var(--v-theme-accent), 0.16);
  color: rgb(var(--v-theme-accent));
}

.moon-quick-access__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.moon-action-button {
  justify-content: flex-start;
  min-width: 0;
  padding-inline: 12px;
  text-align: left;
}

.moon-action-button .moon-action-button__icon {
  display: grid;
  flex: none;
  width: 34px;
  height: 34px;
  border-radius: 8px;
  background: rgba(var(--v-theme-primary), 0.16);
  color: rgb(var(--v-theme-primary));
}

.sidebar .sidebar-item__icon {
  display: grid;
  width: 44px;
  height: 44px;
  border-radius: 10px;
  background: rgba(var(--v-theme-primary), 0.12);
  color: rgb(var(--v-theme-primary));
  transition: background-color 140ms ease, color 140ms ease;
}

.sidebar .sidebar-item,
.sidebar .sidebar-item__content {
  width: 56px;
  height: 56px;
}

.sidebar .sidebar__instances {
  scrollbar-width: thin;
  scrollbar-color: rgba(var(--v-theme-on-surface), 0.32) transparent;
  overscroll-behavior-y: contain;
}

.sidebar .sidebar__instances::-webkit-scrollbar {
  width: 6px;
  height: 6px;
  display: block;
}

.sidebar .sidebar__instances::-webkit-scrollbar-thumb {
  border-radius: 3px;
  background-color: rgba(var(--v-theme-on-surface), 0.32);
}

.sidebar a[aria-current='page'] .sidebar-item__icon,
.sidebar :is(a, button):hover .sidebar-item__icon {
  background: rgba(var(--v-theme-accent), 0.2);
  color: rgb(var(--v-theme-accent));
}

.store {
  width: min(1280px, 100%);
  align-items: stretch;
  margin: 0 auto;
  padding: 16px;
}

.market-base {
  overflow: hidden;
  border: 1px solid rgba(var(--v-theme-on-surface), 0.1);
  border-radius: 14px;
  background: rgba(var(--v-theme-surface), 0.28);
}

.market-base .market-list-header {
  min-height: 48px;
  margin: 10px 10px 4px;
  padding-inline: 12px;
  border: 1px solid rgba(var(--v-theme-on-surface), 0.08);
  border-radius: 10px;
  background: rgba(var(--v-theme-surface), 0.55);
}

.market-base .v-virtual-scroll {
  padding: 4px 8px 12px;
}

.market-base .v-list-item {
  margin: 3px 4px;
  border: 1px solid transparent;
  border-radius: 10px;
}

.market-base .v-list-item:hover,
.market-base .v-list-item--active {
  border-color: rgba(var(--v-theme-primary), 0.26);
}

.market-base .market-right {
  margin: 12px;
  padding: 18px;
  border: 1px solid rgba(var(--v-theme-on-surface), 0.1);
  border-radius: 12px;
  background: rgba(var(--v-theme-surface), 0.58);
}

@media (max-width: 1000px) {
  .moon-quick-access {
    grid-template-columns: minmax(0, 1fr);
  }

  .store {
    padding: 10px;
  }
}

@media (max-width: 700px) {
  .moon-hero {
    min-height: clamp(360px, 62vh, 500px);
  }

  .moon-hero__content {
    width: 100%;
    padding: 22px;
  }

  .moon-quick-access__grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .moon-hero h1 {
    font-size: 28px;
  }

  .market-base .market-right {
    margin: 8px;
    padding: 12px;
  }
}
</style>`,
);
await replaceOnce(
  loginForm,
  `watch(authority, () => {
  emit('seed')
})`,
  `watch(authority, () => {
  emit('seed')
})

const ELY_BY_AUTHORITY = 'https://authserver.ely.by/api/authlib-injector'
const LITTLE_SKIN_AUTHORITY = 'https://littleskin.cn/api/yggdrasil'
const isAddingYggdrasil = ref(false)
const quickAuthError = ref('')

function chooseQuickAuthority(value: string) {
  authority.value = value
  data.username = ''
  data.password = ''
  data.uuid = ''
  quickAuthError.value = ''
  error.value = undefined
  nextTick(() => accountInput.value?.focus())
}

async function chooseYggdrasilProvider(host: string, authorityUrl: string) {
  quickAuthError.value = ''
  const existingElyBy = items.value.find((item) => {
    try {
      return new URL(item.value).hostname === host
    } catch {
      return false
    }
  })
  if (existingElyBy) {
    chooseQuickAuthority(existingElyBy.value)
    return
  }

  isAddingYggdrasil.value = true
  try {
    await addYggdrasilService(authorityUrl)
    const added = items.value.find((item) => {
      try {
        return new URL(item.value).hostname === host
      } catch {
        return false
      }
    })
    chooseQuickAuthority(added?.value || authorityUrl)
  } catch {
    quickAuthError.value = t('loginError.badNetworkOrServer')
  } finally {
    isAddingYggdrasil.value = false
  }
}

function chooseElyBy() {
  return chooseYggdrasilProvider('authserver.ely.by', ELY_BY_AUTHORITY)
}

function chooseLittleSkin() {
  return chooseYggdrasilProvider('littleskin.cn', LITTLE_SKIN_AUTHORITY)
}`,
);

const rendererAssets = path.join(renderer, 'src/assets');
const electronIcons = path.join(electronApp, 'icons');
await mkdir(rendererAssets, { recursive: true });
await mkdir(electronIcons, { recursive: true });
await generateMoonAssets(electronIcons);
await copyFile(path.join(electronIcons, 'moon-logo.png'), path.join(rendererAssets, 'moon-logo.png'));
await copyFile(
  path.join(projectRoot, 'windows/moon-indonesia-background.svg'),
  path.join(rendererAssets, 'moon-indonesia-background.svg'),
);

const electronController = path.join(electronApp, 'main/ElectronController.ts');
const electronControllerSource = await readFile(electronController, 'utf8');
const brandedController = electronControllerSource
  .replaceAll('XMCL Launcher', 'Moon Launcher')
  .replace(
    `    browser.loadURL(url.toString())

    this.logger.log(\`Load main window url \${url.toString()}\`)`,
    `    browser.loadURL(url.toString())

    // Some Windows GPU drivers never emit ready-to-show. A bounded fallback
    // prevents Moon from remaining on a permanent loading screen.
    setTimeout(() => {
      if (!browser.isDestroyed() && !browser.isVisible()) {
        browser.show()
        browser.focus()
      }
    }, 12_000)

    this.logger.log(\`Load main window url \${url.toString()}\`)`,
  );
if (brandedController === electronControllerSource) {
  throw new Error('Failed to apply the Moon launcher window stability patch.');
}
await writeFile(electronController, brandedController);

await writeFile(
  path.join(electronApp, 'main/pluginAutoUpdate.ts'),
  "export const pluginAutoUpdate = async () => {};\n",
);

const upstreamLicense = await readFile(path.join(xmclRoot, 'LICENSE'), 'utf8');
const notices = await readFile(path.join(projectRoot, 'windows/THIRD_PARTY_NOTICES.md'), 'utf8');
const appBuild = path.join(electronApp, 'build');
await mkdir(appBuild, { recursive: true });
await writeFile(path.join(appBuild, 'Moon-Third-Party-Notices.txt'), `${notices}\n\n${upstreamLicense}`);
const releasePlatform = releaseTag.startsWith('linux-v') ? 'Linux' : 'Windows';
console.log(`Prepared Moon Launcher ${releasePlatform} ${appVersion}.`);