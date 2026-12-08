/** The drawing on a project's card; each has a component in src/components/project-figures/. */
export type FigureKind =
    | "rings"
    | "candles"
    | "bids"
    | "network"
    | "contours"
    | "swerve"
    | "terminal"
    | "springs"
    | "graph"
    | "editor"
    | "tiles";

export interface Project {
    readonly title: string;
    readonly description: string;
    /** Comma-separated stack, shown as tags under the description. */
    readonly languages: string;
    /** Where the card leads; opens in a new tab. */
    readonly link: string;
    readonly figure: FigureKind;
}

export const PROJECTS = [
    {
        languages: "NextJS, SQLite, Bun, TypeScript",
        title: "Munchy",
        description:
            "A local-first nutrition tracker designed for logging meals at hyperspeed. Munchy runs an on-device SQLite database with optional Google Drive sync, and supports FatSecret food search, barcode scanning, recipes, and detailed nutrition insights.",
        link: "https://github.com/naowalrahman/munchy",
        figure: "rings",
    },
    {
        languages: "PyTorch, TA-Lib, scikit-learn, FastAPI, TypeScript",
        title: "Machine LEarning Trader (MALET)",
        description:
            "A platform to train, test, and analyze machine learning models for trading. Uses LSTM, CNN, Transformer, and GRU-based architectures to democratize algorithmic trading and backtesting.",
        link: "https://github.com/naowalrahman/malet",
        figure: "candles",
    },
    {
        languages: "NextJS, Firebase, Material UI, TypeScript",
        title: "Aucta",
        description:
            "A full-stack web auction platform with real-time bidding, live updates, and user profile management. Achieves 100% on Google PageSpeed Insights Benchmark using aggressive server-side rendering and NextJS server actions.",
        link: "https://github.com/naowalrahman/aucta",
        figure: "bids",
    },
    {
        languages: "C++",
        title: "Feedforward Neural Network",
        description:
            "A feedforward neural network with multiple activation and loss function support implemented from scratch. Achieves 97.49% accuracy on the MNIST handwritten digits dataset and 100% accuracy on multiple randomized XOR datasets.",
        link: "https://github.com/naowalrahman/neural-network",
        figure: "network",
    },
    {
        languages: "MongoDB, ExpressJS, React, NodeJS",
        title: "EcoVentures",
        description:
            "Find and tour eco-friendly vacation destinations based on air pollution data and user reviews. A full-stack development project created using the OpenWeatherMap REST API and the MERN stack.",
        link: "https://ecoventures-ui.vercel.app",
        figure: "contours",
    },
    {
        languages: "WPILib, Java",
        title: "Jim, reteP, Izzi",
        description:
            "Three award-winning FRC robots that I helped program for StuyPulse Robotics. Worked on swerve drive, computer vision, and autonomous routines. Conducted research on automatic scoring, object detection, and swerve setpoint generation.",
        link: "https://github.com/stuypulse",
        figure: "swerve",
    },
    {
        languages: "C, Ncurses",
        title: "UFM (Unix File Manager)",
        description:
            "A simple file manager for Unix-like systems with a terminal user interface. Features include file and directory creation, deletion, navigation, status bar, as well as file and directory permissions management.",
        link: "https://github.com/naowalrahman/ufm",
        figure: "terminal",
    },
    {
        languages: "VPython",
        title: "Soft Body Simulation",
        description:
            "A soft body composed of nodes of constant mass connected by springs of negligible mass. It is able able to stretch, compress, and (seemingly) bend while still maintaining a rigid nature. All motion impemented purely with Newtonian physics.",
        link: "https://glowscript.org/#/user/trawalphysics/folder/MyPrograms/program/bouncyjelly",
        figure: "springs",
    },
] as const satisfies readonly Project[];

export const SIDE_HOBBIES = [
    {
        languages: "C++, Python",
        title: "Competitive Programming",
        description:
            "A repository of algorithm, data structure, and problem implementations from various programming contests and websites I participate in.",
        link: "https://github.com/naowalrahman/competitive-programming",
        figure: "graph",
    },
    {
        languages: "Lua",
        title: "Naowal.nvim",
        description:
            "A custom Neovim configuration built on LazyVim that I continuously update and maintain in my free time. Features a custom file runner, dashboard, and supertab implementation.",
        link: "https://github.com/naowalrahman/naowal.nvim",
        figure: "editor",
    },
    {
        languages: "Bash, Python, JSON, YAML",
        title: "Dotfiles",
        description:
            "My custom Arch Linux configuration running Hyprland. Using the foot terminal, zsh with zinit and tmux, the pure prompt, themed Firefox, waybar, tofi, btop, and dunst.",
        link: "https://github.com/naowalrahman/dotfiles",
        figure: "tiles",
    },
    // Commenting these out for the foreseeable future
    // {
    //     languages: "Processing, Java",
    //     title: "Gravity Guy",
    //     description:
    //         "A fun, objected-oriented recreation of Gravity Guy. There is level selection, collision detection, touchable and untouchable objects, and restarting capability.",
    //     link: "https://github.com/naowalrahman/gravity-guy",
    // },
    // {
    //     languages: "Python, Sympy, Matplotlib",
    //     title: "Calc",
    //     description: "A fast, hackable, terminal-based calculator with algebra and graphing support.",
    //     link: `${SITE_URL}/calc`,
    // },
    // {
    //     languages: "JavaScript",
    //     title: "RISer",
    //     description:
    //         "A reverse image search browser extension for chromium-based browsers. Uses the Google Images API.",
    //     link: `${SITE_URL}/riser`,
    // },
] as const satisfies readonly Project[];
