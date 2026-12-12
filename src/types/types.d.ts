declare module 'vite-plugin-yaml2';

declare module '*.yml' {
  const data: unknown;
  export default data;
}
