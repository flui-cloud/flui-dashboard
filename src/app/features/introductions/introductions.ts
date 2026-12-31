import { IntroSection, Introduction } from './introduction.model';

const DOCS = 'https://docs.flui.cloud';
const LEVELS = ['None', 'See', 'Change', 'Delete'];

const plain = (title: string, text: string) => ({ title, text: [text] });

export const INTRODUCTIONS: Record<IntroSection, Introduction> = {
  workspaces: {
    section: 'workspaces',
    title: 'Workspaces',
    headline: 'Run your coding agent on your own server.',
    lead: 'A persistent environment with a terminal and your files. Sessions keep running when you disconnect. Works with Claude Code, Codex, OpenCode, Pi and Vibe.',
    steps: [
      {
        title: 'Create the environment',
        text: 'Pick a size and the project its agents can read. Only you can open it, from any device.',
      },
      {
        title: 'Install an agent and give it a task',
        text: 'One click to install, then sign in with your own account. When a command needs approval, you allow or deny it.',
      },
      {
        title: 'Disconnect',
        text: 'The session keeps running, and your Inbox tells you when it needs input. When idle, the Workspace shuts down and keeps your files.',
      },
    ],
    panels: [
      {
        kind: 'sizes',
        label: 'Size',
        sizes: [
          { name: 'Small', memory: '1.25 GB', cpu: '1 CPU' },
          { name: 'Medium', memory: '3 GB', cpu: '2 CPU' },
          { name: 'Large', memory: '6 GB', cpu: '4 CPU' },
        ],
        picked: 1,
      },
      {
        kind: 'talk',
        who: 'Coding agent',
        said: 'Fix the failing checkout tests',
        question: 'Run this command?',
        code: 'npm test',
        answered: 'Allowed',
      },
      {
        kind: 'news',
        paper: true,
        title: 'Your agent finished',
        note: 'Fix the failing checkout tests',
      },
    ],
    similar: plain('Similar to', 'GitHub Codespaces, running on a server you already have.'),
    note: {
      title: 'Not the same as',
      text: [
        { strong: 'Agents' },
        ' are AI tools that call Flui from outside. An ',
        { strong: 'Operator' },
        ' runs inside Flui and investigates incidents.',
      ],
    },
    needs:
      'It reserves memory on one of your servers. You sign in to each agent with your own account.',
    questions: [
      'Which size of Workspace should I choose?',
      'What persists when a Workspace shuts down?',
      'How do I connect a repository to a Workspace?',
    ],
    question: 'What is a Workspace, and how do I start using one?',
    guide: `${DOCS}/tasks/work-in-a-workspace/`,
  },
  operators: {
    section: 'operators',
    title: 'Operators',
    headline: 'AI incident response for your applications.',
    lead: 'When an app crashes or an alert fires, an Operator reads logs, metrics and recent changes, then proposes one fix. It changes nothing without your approval.',
    steps: [
      {
        title: 'Set its scope',
        text: 'Choose the applications it can read and the actions it can propose, such as restart, rollback, scale or more memory.',
      },
      {
        title: 'It investigates',
        text: 'A crash or an alert starts it within half a minute. It reports the likely cause and what it found.',
      },
      {
        title: 'Approve or deny',
        text: 'The request reaches your Inbox, and your phone if its notifications are on. Flui applies the change you approve and checks the result.',
      },
    ],
    panels: [
      {
        kind: 'scope',
        label: 'Can read',
        names: [
          { name: 'shop-web', on: true },
          { name: 'checkout-api', on: true },
          { name: 'docs', on: false },
        ],
        then: 'Can propose',
        chips: [
          { icon: 'lucideRotateCw', text: 'Restart' },
          { icon: 'lucideMemoryStick', text: 'More memory' },
        ],
      },
      {
        kind: 'progress',
        label: 'Operator: shop-on-call',
        items: [
          { icon: 'lucideCircleX', tone: 'fault', text: 'checkout-api crashed' },
          { icon: 'lucideCircleCheck', tone: 'good', text: 'Read logs, metrics and changes' },
          {
            icon: 'lucideMemoryStick',
            tone: 'fault',
            text: 'Likely cause: out of memory',
            look: 'strong',
          },
        ],
      },
      {
        kind: 'decision',
        paper: true,
        title: 'Raise the memory of checkout-api',
        note: '512 MB → 1 GB',
        buttons: ['Allow', 'Deny'],
        result: 'Applied. The app is running.',
      },
    ],
    note: {
      title: 'Not the same as',
      text: [
        { strong: 'Agents' },
        ' are AI tools that call Flui from outside. A ',
        { strong: 'Workspace' },
        ' is a remote environment where you run a coding agent.',
      ],
    },
    needs: 'Requires an AI model connected to Flui. Limited to 20 runs a day by default.',
    questions: [
      'Which actions can an Operator propose?',
      'What triggers a run of an Operator?',
      'Which AI models can an Operator use?',
    ],
    question: 'What is an Operator, and how do I set one up?',
    guide: `${DOCS}/tasks/put-an-operator-on-watch/`,
  },
  agents: {
    section: 'agents',
    title: 'Agents',
    headline: 'Give your AI tools scoped access to Flui.',
    lead: 'Connect any MCP client with its own key. Set permissions per area, approve changes, and review every action.',
    steps: [
      {
        title: 'Create a key',
        text: 'Set the access level for each area: See, Change or Delete. Some areas offer fewer levels.',
      },
      {
        title: 'Approve changes',
        text: 'A request that needs approval waits in Flui. Allow it once or deny it. Some can be allowed always.',
      },
      {
        title: 'Audit and revoke',
        text: 'Every action is logged, including the ones you denied. Revoke the key at any time.',
      },
    ],
    panels: [
      {
        kind: 'levels',
        label: 'Permissions of this key',
        levels: LEVELS,
        rows: [
          { name: 'Applications', at: 2 },
          { name: 'Backups', at: 1, of: 3 },
          { name: 'Mail', at: 0, of: 2 },
        ],
      },
      {
        kind: 'decision',
        paper: true,
        title: 'Restart shop-web',
        note: 'Requested by your agent',
        buttons: ['Allow once', 'Allow always', 'Deny'],
        result: 'Restarted',
      },
      {
        kind: 'rows',
        label: 'Activity',
        rows: [
          { icon: 'lucideEye', text: 'Read the status of shop-web', note: '10:02' },
          { icon: 'lucideCircleCheck', tone: 'good', text: 'Restarted shop-web', note: '10:04' },
          { icon: 'lucideCircleMinus', text: 'Stop docs: denied', note: '10:09' },
        ],
      },
    ],
    note: {
      title: 'Not the same as',
      text: [
        'An ',
        { strong: 'Operator' },
        ' runs inside Flui and investigates incidents. A ',
        { strong: 'Workspace' },
        ' is a remote environment where you run a coding agent.',
      ],
    },
    needs: 'An agent never has more permissions than you.',
    questions: [
      'How do I connect my agent to Flui?',
      'Which permissions should I give an agent key?',
      'How do I revoke an agent key?',
    ],
    question: 'How do I connect an AI agent to Flui, and what can it do?',
    guide: `${DOCS}/tasks/connect-an-agent/`,
  },
  applications: {
    section: 'applications',
    title: 'Applications',
    headline: 'Deploy from a repository, an image or the App catalog.',
    lead: 'Flui builds, releases and exposes your app over HTTPS, with logs, metrics and rollback.',
    steps: [
      {
        title: 'Choose a source',
        text: 'A GitHub repository, a Docker image, a Flui template or an app from the App catalog.',
      },
      {
        title: 'Build and release',
        text: 'Flui checks the capacity of the cluster, builds the image and starts the app. You follow each step live.',
      },
      {
        title: 'Operate it',
        text: 'Endpoints, logs, metrics and releases are in one place. Roll back when a release goes wrong.',
      },
    ],
    panels: [
      {
        kind: 'options',
        label: 'Choose how to deploy',
        options: [
          { icon: 'lucideGitBranch', text: 'Repository' },
          { icon: 'lucideContainer', text: 'Docker image' },
          { icon: 'lucideFileText', text: 'Flui template' },
          { icon: 'lucideStore', text: 'App catalog' },
        ],
        picked: 0,
      },
      {
        kind: 'progress',
        label: 'shop-web',
        items: [
          { icon: 'lucideCircleCheck', tone: 'good', text: 'Check capacity' },
          { icon: 'lucideCircleCheck', tone: 'good', text: 'Build the image' },
          { icon: 'lucideCircleCheck', tone: 'good', text: 'Start shop-web' },
        ],
      },
      {
        kind: 'rows',
        paper: true,
        rows: [
          {
            icon: 'lucidePackage',
            tone: 'accent',
            text: 'shop-web',
            look: 'strong',
            note: 'Running',
            noteTone: 'good',
          },
          { icon: 'lucideLock', text: 'shop.example.com', look: 'link' },
          { icon: 'lucideFileText', text: 'GET /cart 200 in 38 ms', look: 'code' },
          { icon: 'lucideHistory', text: 'Release 7', button: 'Roll back' },
        ],
      },
    ],
    similar: plain(
      'Similar to',
      'Heroku and Render. You pay for the servers, not per application.',
    ),
    note: plain(
      'Requirements',
      'A cluster to deploy to. To deploy from a repository, connect GitHub first.',
    ),
    noteHasNeeds: true,
    needs: 'Requires a cluster. To deploy from a repository, connect GitHub first.',
    questions: [
      'How do I deploy my repository?',
      'Do I need a Dockerfile to deploy an application?',
      'How do I use my own domain for an application?',
    ],
    question: 'How do I deploy my first application?',
    guide: `${DOCS}/tasks/deploy-an-application/`,
  },
  data: {
    section: 'data',
    title: 'Data stores',
    headline: 'Managed databases, caches, queues and object storage on your own servers.',
    lead: 'Private by default, with credentials injected into your apps. Point-in-time recovery for PostgreSQL and MariaDB.',
    steps: [
      {
        title: 'Choose an engine',
        text: 'Pick the engine that replaces the service you use today.',
      },
      {
        title: 'Connect your applications',
        text: 'Flui generates the credentials and injects the connection string into the app.',
      },
      {
        title: 'Recover to a point in time',
        text: 'Continuous backup restores PostgreSQL or MariaDB to any moment in the retention window, into a new database.',
      },
    ],
    panels: [
      {
        kind: 'swap',
        heads: ['Instead of', 'Use'],
        pairs: [
          { from: 'Amazon RDS', to: 'PostgreSQL, MariaDB' },
          { from: 'ElastiCache', to: 'Redis, Valkey' },
          { from: 'Amazon S3', to: 'Garage' },
          { from: 'DocumentDB', to: 'FerretDB', wideOnly: true },
          { from: 'Amazon MSK', to: 'Kafka' },
        ],
      },
      {
        kind: 'progress',
        label: 'shop-db',
        items: [
          { icon: 'lucideCircleCheck', tone: 'good', text: 'Start PostgreSQL' },
          { icon: 'lucideCircleCheck', tone: 'good', text: 'Generate credentials' },
          { icon: 'lucideCircleCheck', tone: 'good', text: 'Inject them into checkout-api' },
        ],
      },
      {
        kind: 'decision',
        paper: true,
        title: 'Restore to 12:41 today',
        note: 'Before the bad migration',
        buttons: ['Restore'],
        result: 'shop-db-1241 is ready',
      },
    ],
    similar: plain('Similar to', 'Amazon RDS, ElastiCache and S3, with no price per database.'),
    note: plain(
      'Good to know',
      'No public address. Browse the data in the built-in console, or open a tunnel from your machine.',
    ),
    needs:
      'Uses CPU, memory and disk on your cluster. Backups need a storage destination outside it.',
    questions: [
      'Which database engine should I choose?',
      'How do I import an existing database?',
      'How do I enable backups for a database?',
    ],
    question: 'Which data stores can I run on Flui, and how do I add one?',
    guide: `${DOCS}/tasks/install-from-the-catalog/`,
  },
  clusters: {
    section: 'clusters',
    title: 'Clusters',
    headline: 'Create a cluster on a cloud provider or on servers you already have.',
    lead: 'A cluster pools the CPU and memory of one or more servers over a private network. Flui installs K3s, a lightweight Kubernetes, and sets up ingress, firewall, TLS certificates and monitoring.',
    steps: [
      {
        title: 'Choose provider, region and server size',
        text: 'See the estimated monthly cost before anything is created. The cluster is usually ready in a few minutes.',
      },
      {
        title: 'Deploy to the cluster',
        text: 'Each app runs on a server with enough free CPU and memory. With two or more replicas, it keeps serving if a worker fails.',
      },
      {
        title: 'Scale it',
        text: 'Add servers by hand, or let the cluster add them within a limit and a budget you set.',
      },
    ],
    panels: [
      {
        kind: 'options',
        label: 'Provider',
        options: [{ text: 'Hetzner Cloud' }, { text: 'Vultr' }, { text: 'Your own servers' }],
        picked: 0,
        after: { icon: 'lucideServer', text: '2 servers, 4 CPU, 8 GB each' },
      },
      {
        kind: 'rows',
        label: 'Where the replicas run',
        rows: [
          { icon: 'lucidePackage', text: 'shop-web', note: 'Server 1' },
          { icon: 'lucidePackage', text: 'checkout-api', note: 'Server 1, Server 2' },
        ],
      },
      {
        kind: 'decision',
        paper: true,
        title: 'Add a server to shop-eu',
        note: 'Within your limit of 4 servers',
        buttons: ['Add server'],
        result: 'Server 3 is ready',
      },
    ],
    similar: plain(
      'Similar to',
      "Amazon EKS and Google GKE, already configured. You don't need to manage Kubernetes.",
    ),
    note: plain(
      'Cost',
      'Your provider bills each server from creation until you delete it. Servers you already own add no cost.',
    ),
    noteHasNeeds: true,
    needs:
      'Your provider bills each server until you delete it. Servers you already own add no cost.',
    questions: [
      'How many servers do I need in a cluster?',
      'How much will a cluster cost?',
      'Can I use my own servers for a cluster?',
    ],
    question: 'What is a cluster, and how do I create one?',
    guide: `${DOCS}/tasks/add-a-cluster/`,
  },
};
