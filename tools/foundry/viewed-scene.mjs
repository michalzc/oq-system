// A scene on the canvas for the `start-dev test` suites that need rendered tokens or the token HUD.

/**
 * Creates a temporary scene. At the end of the suite the canvas returns to the scene it showed before and the
 * temporary one is deleted. It is not in the fixture record: after a reload in the middle of the suite, delete it by
 * hand.
 * @param {{defer: Function, until: Function, note: Function}} context the suite's context
 * @param {string} name
 * @returns {Promise<{scene: Scene, view: () => Promise<void>}>} `view` shows the scene, with every token added to it
 *   so far drawn
 */
export async function viewedScene({ defer, until, note }, name) {
  const { canvas, foundry } = globalThis;
  const previous = canvas.scene;
  const scene = await foundry.documents.Scene.implementation.create({ name, active: false, navigation: false });
  defer(async () => {
    await canvas.tokens?.hud.close();
    // Animations still running, such as the names of new effects over a token, throw once their canvas is gone. Core
    // keeps the unnamed ones under symbols.
    const { CanvasAnimation } = foundry.canvas.animation;
    await until(() => !Reflect.ownKeys(CanvasAnimation.animations).length, 10000, 'the canvas animations to end');
    await previous?.view();
    await scene.delete();
  });
  note('scene', { sceneId: scene.id });
  const view = async () => {
    await scene.view();
    const drawn = () => canvas.ready && canvas.scene === scene && scene.tokens.every(({ object }) => object);
    await until(drawn, 15000, `the canvas of ${name}`);
  };
  return { scene, view };
}
