// Every project's ASCII scene, by the art kind its card names.
import type { ArtKind } from "../../../data/projects";
import type { Scene } from "../scene";
import { auction } from "./auction";
import { candles } from "./candles";
import { donut } from "./donut";
import { files } from "./files";
import { jelly } from "./jelly";
import { maze } from "./maze";
import { neovim } from "./neovim";
import { network } from "./network";
import { swerve } from "./swerve";
import { tiling } from "./tiling";
import { topo } from "./topo";

export const SCENES = {
    donut,
    candles,
    auction,
    network,
    topo,
    swerve,
    files,
    jelly,
    maze,
    neovim,
    tiling,
} satisfies Record<ArtKind, Scene>;
