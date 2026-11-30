const f = (topic, concept, definition, scenario, tags) => ({
  topic,
  concept,
  definition,
  scenario,
  tags,
});
export const facts = {
  OS: [
    f(
      'Processes',
      'Process',
      'a program in execution with its own address space and operating-system resources',
      'two independent programs must run concurrently without sharing a single execution context',
      ['Operating Systems', 'Processes'],
    ),
    f(
      'Threads',
      'Thread',
      'a lightweight execution path within a process that shares the process address space',
      'one application needs several tasks to execute concurrently while sharing memory',
      ['Operating Systems', 'Concurrency'],
    ),
    f(
      'Virtual memory',
      'Virtual memory',
      'an abstraction that gives each process a large private address space backed by physical memory and storage',
      'a machine must run processes whose combined memory needs exceed installed RAM',
      ['Operating Systems', 'Memory Management'],
    ),
    f(
      'Paging',
      'Paging',
      'a memory-management scheme that divides virtual memory into fixed-size pages and physical memory into frames',
      'the OS needs fixed-size memory blocks so a process need not occupy contiguous physical RAM',
      ['Operating Systems', 'Memory Management'],
    ),
    f(
      'Deadlocks',
      'Deadlock',
      'a state where a set of processes wait forever for resources held by one another',
      'two tasks each hold one resource and wait for the other resource indefinitely',
      ['Operating Systems', 'Concurrency'],
    ),
    f(
      'Mutexes',
      'Mutex',
      'a mutual-exclusion lock that lets only one thread enter a protected critical section at a time',
      'multiple threads update one shared counter and only one may modify it at once',
      ['Operating Systems', 'Concurrency'],
    ),
    f(
      'Semaphores',
      'Semaphore',
      'a synchronization primitive with a counter used to control access to a set of resources',
      'a service must allow at most five workers to use a limited resource pool concurrently',
      ['Operating Systems', 'Concurrency'],
    ),
    f(
      'Context switching',
      'Context switch',
      'saving one execution context and restoring another so the CPU can run a different process or thread',
      'the scheduler pauses one process and resumes another on the same CPU core',
      ['Operating Systems', 'Processes'],
    ),
    f(
      'CPU scheduling',
      'CPU scheduler',
      'the operating-system component that selects which ready process or thread runs next',
      'several ready tasks compete for a CPU and the OS must choose the next task',
      ['Operating Systems', 'Scheduling'],
    ),
    f(
      'Kernel',
      'Kernel',
      'the privileged core of an operating system that manages hardware and system resources',
      'software needs a trusted operating-system layer to manage memory, devices, and CPU access',
      ['Operating Systems', 'Linux'],
    ),
    f(
      'System calls',
      'System call',
      'a controlled interface through which a user program requests a service from the operating-system kernel',
      'an application needs to ask the OS to open a file or create a process',
      ['Operating Systems', 'Processes'],
    ),
    f(
      'File systems',
      'File system',
      'the structures and rules an operating system uses to organize, store, and retrieve files',
      'an OS needs to map human-readable file names to persistent storage blocks',
      ['Operating Systems', 'Storage'],
    ),
    f(
      'Race conditions',
      'Race condition',
      'a bug where a result depends on the timing or interleaving of concurrent operations',
      'two threads read the same balance and then overwrite each other’s updates',
      ['Operating Systems', 'Concurrency'],
    ),
    f(
      'LRU replacement',
      'Least Recently Used (LRU)',
      'a page-replacement policy that evicts the page that has not been used for the longest time',
      'memory is full and the OS needs a rule that removes the least recently accessed page',
      ['Operating Systems', 'Memory Management'],
    ),
    f(
      'Interrupts',
      'Interrupt',
      'a signal that requests the CPU pause its current work and handle an event',
      'a network device needs to notify the processor that a packet has arrived',
      ['Operating Systems', 'Hardware'],
    ),
  ],
  DBMS: [
    f(
      'Relational data',
      'Relational database',
      'a database that organizes data into tables of rows and columns with relationships between tables',
      'an application stores customers and orders in structured tables connected by identifiers',
      ['DBMS', 'SQL'],
    ),
    f(
      'Transactions',
      'Database transaction',
      'a logical unit of database work that is committed completely or rolled back',
      'a bank transfer must debit one account and credit another as one all-or-nothing operation',
      ['DBMS', 'ACID'],
    ),
    f(
      'ACID',
      'ACID properties',
      'the transaction guarantees of atomicity, consistency, isolation, and durability',
      'a transaction system must preserve correctness and committed changes across failures',
      ['DBMS', 'Transactions'],
    ),
    f(
      'Primary keys',
      'Primary key',
      'a column or column set that uniquely identifies each row in a table',
      'each student row needs a unique identifier that cannot be duplicated',
      ['DBMS', 'SQL'],
    ),
    f(
      'Foreign keys',
      'Foreign key',
      'a column or column set that references a key in another table to enforce referential integrity',
      'each order must reference an existing customer record',
      ['DBMS', 'SQL'],
    ),
    f(
      'Database indexes',
      'Database index',
      'an auxiliary data structure that speeds up lookups at the cost of storage and write overhead',
      'a frequently searched email field needs faster lookups than scanning every row',
      ['DBMS', 'Performance'],
    ),
    f(
      'Normalization',
      'Normalization',
      'organizing relational tables to reduce duplicate data and update anomalies',
      'a schema repeats a customer address on every order and updates become inconsistent',
      ['DBMS', 'Database Design'],
    ),
    f(
      'Joins',
      'SQL join',
      'an operation that combines rows from tables using a related column',
      'a report needs each order alongside the matching customer name',
      ['DBMS', 'SQL'],
    ),
    f(
      'Isolation levels',
      'Transaction isolation level',
      'a defined degree of protection against interference between concurrent database transactions',
      'an application must choose how visible another transaction’s intermediate changes may be',
      ['DBMS', 'Transactions'],
    ),
    f(
      'B-trees',
      'B-tree index',
      'a balanced tree structure commonly used to support efficient database searches and range queries',
      'a database needs an ordered index that can find values and scan a range efficiently',
      ['DBMS', 'Indexes'],
    ),
    f(
      'Query plans',
      'Query execution plan',
      'the database optimizer’s selected sequence of operations for executing a query',
      'a developer wants to see whether a query uses an index or scans a table',
      ['DBMS', 'Performance'],
    ),
    f(
      'Views',
      'Database view',
      'a named query that presents data from one or more tables as a virtual table',
      'an analyst needs a reusable read-only representation of selected columns and rows',
      ['DBMS', 'SQL'],
    ),
    f(
      'Database sharding',
      'Sharding',
      'horizontally partitioning records across multiple database servers',
      'a dataset outgrows one database node and records must be distributed across nodes',
      ['DBMS', 'Distributed Systems'],
    ),
    f(
      'Document databases',
      'Document database',
      'a database that stores records as flexible, self-contained documents rather than fixed relational rows',
      'an application stores records with nested fields that vary between entries',
      ['DBMS', 'MongoDB'],
    ),
    f(
      'Write-ahead logging',
      'Write-ahead log (WAL)',
      'a log of intended changes written to durable storage before the database applies those changes',
      'a database needs to recover committed transactions after a sudden crash',
      ['DBMS', 'Recovery'],
    ),
  ],
  OOPs: [
    f(
      'Encapsulation',
      'Encapsulation',
      'bundling state with its behavior and controlling access to internal details',
      'a class should prevent callers from directly assigning an invalid account balance',
      ['OOPs', 'Java'],
    ),
    f(
      'Abstraction',
      'Abstraction',
      'exposing essential operations while hiding unnecessary implementation details',
      'a client calls a simple payment interface without knowing the provider’s internal steps',
      ['OOPs', 'Design'],
    ),
    f(
      'Inheritance',
      'Inheritance',
      'a mechanism where a class derives and can extend behavior from another class',
      'several specialized employee types share common fields and behavior from a base type',
      ['OOPs', 'Java'],
    ),
    f(
      'Polymorphism',
      'Polymorphism',
      'using a common interface while allowing different concrete types to provide their own behavior',
      'one caller invokes the same draw operation on circles and rectangles',
      ['OOPs', 'Design'],
    ),
    f(
      'Method overloading',
      'Method overloading',
      'defining multiple methods with the same name but different parameter lists',
      'a type offers a print operation that accepts either a string or an integer',
      ['OOPs', 'Java'],
    ),
    f(
      'Method overriding',
      'Method overriding',
      'a subclass providing a new implementation of an inherited method with the same signature',
      'a subclass changes the inherited sound operation to match its own behavior',
      ['OOPs', 'Java'],
    ),
    f(
      'Interfaces',
      'Interface',
      'a contract that declares operations a type promises to implement',
      'unrelated classes need to guarantee they support the same save operation',
      ['OOPs', 'Design'],
    ),
    f(
      'Abstract classes',
      'Abstract class',
      'a non-instantiable base class that may provide shared implementation and abstract operations',
      'related subclasses need shared code plus required behavior that each subclass supplies',
      ['OOPs', 'Java'],
    ),
    f(
      'Constructors',
      'Constructor',
      'a special operation used to initialize a newly created object',
      'an object must receive its required dependencies and valid starting values when created',
      ['OOPs', 'Java'],
    ),
    f(
      'Composition',
      'Composition',
      'a design relationship where an object is built from and owns other objects',
      'a car contains an engine object as part of its implementation',
      ['OOPs', 'Design'],
    ),
    f(
      'Association',
      'Association',
      'a relationship where objects know about or use one another without ownership being implied',
      'a teacher and a course reference each other but neither controls the other’s lifetime',
      ['OOPs', 'Design'],
    ),
    f(
      'Cohesion',
      'Cohesion',
      'the degree to which the responsibilities of a module belong together',
      'a module should focus on one closely related set of responsibilities',
      ['OOPs', 'Design'],
    ),
    f(
      'Coupling',
      'Coupling',
      'the degree of dependency between modules, with lower coupling generally easing changes',
      'a service should avoid knowing the internal details of many other services',
      ['OOPs', 'Design'],
    ),
    f(
      'Open-closed principle',
      'Open-closed principle',
      'software entities should allow behavior to be extended without modifying stable existing code',
      'new payment methods should be added without editing a large switch statement',
      ['OOPs', 'SOLID'],
    ),
    f(
      'Dependency injection',
      'Dependency injection',
      'providing an object’s dependencies from outside rather than constructing them internally',
      'a service should receive a replaceable database adapter for easier testing',
      ['OOPs', 'Design'],
    ),
  ],
  CN: [
    f(
      'TCP',
      'Transmission Control Protocol (TCP)',
      'a connection-oriented transport protocol that provides ordered, reliable byte-stream delivery',
      'a client needs reliable ordered delivery for a file transfer',
      ['Computer Networks', 'Networking'],
    ),
    f(
      'UDP',
      'User Datagram Protocol (UDP)',
      'a connectionless transport protocol that sends datagrams without guaranteeing delivery or order',
      'a live voice application prefers low latency and can tolerate occasional packet loss',
      ['Computer Networks', 'Networking'],
    ),
    f(
      'DNS',
      'Domain Name System (DNS)',
      'a distributed naming system that resolves domain names to network records such as IP addresses',
      'a browser must find the IP address associated with a website hostname',
      ['Computer Networks', 'DNS'],
    ),
    f(
      'DHCP',
      'Dynamic Host Configuration Protocol (DHCP)',
      'a protocol that automatically assigns network configuration such as IP addresses to clients',
      'a laptop joins a network and receives an address and gateway without manual setup',
      ['Computer Networks', 'Networking'],
    ),
    f(
      'HTTP',
      'Hypertext Transfer Protocol (HTTP)',
      'an application-layer request-response protocol used to transfer web resources',
      'a browser requests a page and a web server returns a response',
      ['Computer Networks', 'Web'],
    ),
    f(
      'HTTPS',
      'HTTPS',
      'HTTP carried over a TLS-protected connection to provide confidentiality and server authentication',
      'a user submits a password and the browser must protect it in transit',
      ['Computer Networks', 'Security'],
    ),
    f(
      'TLS',
      'Transport Layer Security (TLS)',
      'a cryptographic protocol that protects communications and authenticates peers',
      'two network endpoints need encrypted communication and server identity verification',
      ['Computer Networks', 'Security'],
    ),
    f(
      'IP addressing',
      'Internet Protocol (IP)',
      'the network-layer protocol that addresses and routes packets between networks',
      'packets need source and destination addresses to travel across networks',
      ['Computer Networks', 'Networking'],
    ),
    f(
      'Subnetting',
      'Subnetting',
      'dividing an IP network into smaller logical networks using a prefix length or mask',
      'a network administrator needs separate address ranges for departments',
      ['Computer Networks', 'Networking'],
    ),
    f(
      'Routers',
      'Router',
      'a network device that forwards packets between different IP networks',
      'traffic must move from a local network to a remote network using routing decisions',
      ['Computer Networks', 'Networking'],
    ),
    f(
      'Switches',
      'Network switch',
      'a local-network device that forwards frames between ports based on link-layer addresses',
      'devices on one Ethernet LAN need frames delivered to the correct local port',
      ['Computer Networks', 'Networking'],
    ),
    f(
      'NAT',
      'Network Address Translation (NAT)',
      'a technique that maps addresses between private and public network spaces',
      'many private hosts share one public IPv4 address when accessing the internet',
      ['Computer Networks', 'Networking'],
    ),
    f(
      'TCP handshake',
      'TCP three-way handshake',
      'the SYN, SYN-ACK, ACK exchange used to establish a TCP connection',
      'a client and server need to synchronize sequence numbers before exchanging TCP data',
      ['Computer Networks', 'TCP'],
    ),
    f(
      'OSI model',
      'OSI model',
      'a seven-layer reference model for organizing network communication functions',
      'a learner needs a layered framework to discuss physical, transport, and application functions',
      ['Computer Networks', 'Networking'],
    ),
    f(
      'Load balancing',
      'Load balancing',
      'distributing incoming requests across multiple servers to improve availability or capacity',
      'a web service needs to spread requests over several healthy instances',
      ['Computer Networks', 'Architecture'],
    ),
  ],
};
const skillTags = {
  OS: ['Operating Systems', 'Linux'],
  DBMS: ['DBMS', 'SQL'],
  OOPs: ['OOPs', 'Java'],
  CN: ['Computer Networks', 'Networking'],
};
function shuffle(items, seed) {
  const a = [...items];
  let x = seed + 1;
  for (let i = a.length - 1; i > 0; i--) {
    x = (x * 9301 + 49297) % 233280;
    const j = Math.floor((x / 233280) * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export function makeQuestionBank() {
  const bank = [];
  for (const [subject, items] of Object.entries(facts)) {
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const other = items.filter((_, j) => j !== i);
      const conceptChoices = shuffle(
        [
          item.concept,
          ...shuffle(
            other.map((x) => x.concept),
            i + items.length,
          ).slice(0, 3),
        ],
        i + items.length,
      );
      const definitionChoices = shuffle(
        [
          item.definition,
          ...shuffle(
            other.map((x) => x.definition),
            i + items.length + 9,
          ).slice(0, 3),
        ],
        i + items.length + 9,
      );
      const variants = [
        {
          text: `Which statement best describes ${item.concept}?`,
          options: definitionChoices,
          answer: definitionChoices.indexOf(item.definition),
        },
        {
          text: `Which concept matches this description: ${item.definition[0].toUpperCase() + item.definition.slice(1)}?`,
          options: conceptChoices,
          answer: conceptChoices.indexOf(item.concept),
        },
        {
          text: `A system has this need: ${item.scenario[0].toUpperCase() + item.scenario.slice(1)}. Which concept is most relevant?`,
          options: conceptChoices,
          answer: conceptChoices.indexOf(item.concept),
        },
        {
          text: `What is the key role of ${item.concept}?`,
          options: definitionChoices,
          answer: definitionChoices.indexOf(item.definition),
        },
      ];
      for (let n = 0; n < variants.length; n++) {
        const v = variants[n];
        bank.push({
          subject,
          topic: item.topic,
          difficulty: ['easy', 'medium', 'hard', 'medium'][n],
          type: 'mcq',
          text: v.text,
          options: v.options,
          answer: v.answer,
          explanation: `${item.concept} is ${item.definition}.`,
          tags: [...new Set([...item.tags, ...skillTags[subject]])],
        });
      }
    }
  }
  return bank;
}
export function makeInterviewBank() {
  const bank = [];
  for (const [subject, items] of Object.entries(facts)) {
    for (const item of items.slice(0, 10)) {
      bank.push({
        subject,
        topic: item.topic,
        difficulty: 'medium',
        type: 'conceptual',
        text: `Explain ${item.concept} and describe when you would use it.`,
        options: [],
        answer: '',
        tags: [...new Set([...item.tags, ...skillTags[subject]])],
      });
    }
  }
  return bank;
}
