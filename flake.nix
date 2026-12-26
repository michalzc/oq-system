{
  description = "Development environment for the OpenQuest Foundry VTT system";

  inputs = {
    foundry-dev.url = "github:michalzc/foundry-dev";
    nixpkgs.follows = "foundry-dev/nixpkgs";
    backlog-md.url = "github:MrLesk/Backlog.md";
  };

  outputs =
    { foundry-dev, nixpkgs, backlog-md, ... }:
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
        foundry = {
          version = "14.371";
          sha256 = "sha256-AjqoPT3ACvnbHeIGU9Exf2N/24DPM+8PiIW0DPN5wec=";
        };
        nodejsMajor = 24;
        port = 32000;
        extraPackages = [
          backlog-md.packages.${system}.default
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
