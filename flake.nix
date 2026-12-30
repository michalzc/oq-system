{
  description = "Development environment for the OpenQuest Foundry VTT system";

  inputs = {
    foundry-dev.url = "github:michalzc/foundry-dev";
    nixpkgs.follows = "foundry-dev/nixpkgs";
  };

  outputs =
    { foundry-dev, nixpkgs, ... }:
    let
      system = "x86_64-linux";
      pkgs = nixpkgs.legacyPackages.${system};
      # Yarn 1 calls the deprecated url.parse() on every run; silence only that warning (DEP0169), in the shell and in
      # the build commands start-dev runs.
      yarn = pkgs.symlinkJoin {
        name = "yarn";
        paths = [ (pkgs.yarn.override { nodejs = pkgs.nodejs_24; }) ];
        nativeBuildInputs = [ pkgs.makeWrapper ];
        postBuild = ''
          for bin in yarn yarnpkg; do
            wrapProgram $out/bin/$bin --suffix NODE_OPTIONS " " --disable-warning=DEP0169
          done
        '';
      };
      env = foundry-dev.lib.mkFoundryEnvironment {
        inherit system;
        foundry = foundry-dev.lib.foundryArchives."14.371";
        nodejsMajor = 24;
        port = 32000;
        extraPackages = [
          foundry-dev.packages.${system}.backlog-md
          yarn
          pkgs.gh
        ];
        development = {
          packageType = "system";
          packageId = "oq";
          worldId = "oq-dev";
          worldTitle = "OpenQuest Development";
          autoJoin = "Gamemaster";
          # Headless Chromium gets no WebGL without it, and Foundry pages do not load without WebGL.
          browserArgs = [ "--enable-gpu" ];
          buildCommand = [
            "${yarn}/bin/yarn"
            "build"
          ];
          watchCommand = [
            "${yarn}/bin/yarn"
            "dev"
          ];
          # Browser suites for `start-dev test`; only oq-dev is approved because the suites write fixtures.
          test = {
            suites = {
              condition-sources = "tools/foundry/condition-sources.mjs";
              effect = "tools/foundry/apply-effect.mjs";
              effect-editor = "tools/foundry/effect-editor.mjs";
              item-passives = "tools/foundry/item-passives.mjs";
              roll-dialog = "tools/foundry/roll-dialog.mjs";
            };
            allowedWorlds = [ "oq-dev" ];
          };
        };
      };
    in
    {
      devShells.${system} = {
        default = env.devShell;
        foundry = env.devShell;
      };
      apps.${system} = {
        start-foundry = env.app;
        start-dev = env.devApp;
      };
      packages.${system} = {
        foundryvtt = env.package;
        foundryvtt-14 = env.package;
        start-foundry = env.launcher;
        start-dev = env.devLauncher;
      };
      formatter.${system} = env.formatter;
    };
}
