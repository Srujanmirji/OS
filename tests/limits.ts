/** Longest wait for something to appear. GitHub's software renderer needs several times longer than a real GPU. */
export const limit = (ms: number): number => (process.env.CI ? ms * 3 : ms);
