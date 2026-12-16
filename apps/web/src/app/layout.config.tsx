import type { BaseLayoutProps, LinkItemType } from "fumadocs-ui/layouts/shared";

const discordLogo = "/icon/discord.svg";
const npmLogo = "/icon/npm.svg";
const xLogo = "/icon/x.svg";
const mainLogoDark = "/logo-dark.svg";
const mainLogoLight = "/logo-light.svg";

export const logo = (
  <>
    <img alt="" src={mainLogoLight} width={24} height={24} className="dark:hidden" />
    <img alt="" src={mainLogoDark} width={24} height={24} className="hidden dark:block" />
  </>
);

export const links: LinkItemType[] = [
  {
    text: "Docs",
    url: "/docs",
    active: "nested-url",
  },
  {
    text: "Builder",
    url: "/new",
  },
  {
    text: "Starters",
    url: "/stacks",
    active: "nested-url",
  },
  {
    text: "Analytics",
    url: "/analytics",
  },
  {
    text: "Showcase",
    url: "/showcase",
  },
  {
    text: "Sponsors",
    url: "/sponsors",
  },
  {
    text: "Demo",
    url: "https://my-better-t-app.amanv.cloud/",
    external: true,
  },
  {
    text: "NPM",
    icon: <img src={npmLogo} alt="npm" className="size-4 invert-0 dark:invert" />,
    label: "NPM",
    type: "icon",
    url: "https://www.npmjs.com/package/create-better-t-stack",
    external: true,
    secondary: true,
  },
  {
    text: "X",
    icon: <img src={xLogo} alt="x" className="size-4 invert dark:invert-0" />,
    label: "X",
    type: "icon",
    url: "https://x.com/amanvarshney01",
    external: true,
    secondary: true,
  },
  {
    text: "Discord",
    icon: <img src={discordLogo} alt="discord" className="size-5 invert-0 dark:invert" />,
    label: "Discord",
    type: "icon",
    url: "https://discord.gg/ZYsbjpDaM5",
    external: true,
    secondary: true,
  },
];

export const baseOptions: BaseLayoutProps = {
  nav: {
    title: (
      <>
        {logo}
        <span className="inline shrink-0 whitespace-nowrap font-medium font-mono text-base tracking-tighter md:hidden xl:inline">
          Better T Stack
        </span>
      </>
    ),
  },
  links: links,
  githubUrl: "https://github.com/AmanVarshney01/create-better-t-stack",
};
