import { availableParallelism } from 'node:os'
import { parentPort, Worker } from 'node:worker_threads'

type Reply<R> = { index: number; result: R } | { index: number; error: string }

/** Hand jobs one at a time to a worker per core; results keep job order. */
export async function runPool<J, R>(
  script: URL,
  jobs: readonly J[],
  onResult?: (result: R) => void,
): Promise<R[]> {
  const results: R[] = []
  let next = 0
  let failed = false
  const count = Math.min(availableParallelism(), jobs.length)
  await Promise.all(
    Array.from(
      { length: count },
      () =>
        new Promise<void>((resolve, reject) => {
          const worker = new Worker(script)
          const take = () => {
            if (failed || next >= jobs.length) {
              worker.terminate()
              return resolve()
            }
            const index = next++
            worker.postMessage({ index, job: jobs[index] })
          }
          const fail = (error: Error) => {
            failed = true
            worker.terminate()
            reject(error)
          }
          worker.on('message', (reply: Reply<R>) => {
            if ('error' in reply) return fail(new Error(reply.error))
            results[reply.index] = reply.result
            onResult?.(reply.result)
            take()
          })
          worker.on('error', fail)
          take()
        }),
    ),
  )
  return results
}

/** The worker side of runPool. */
export function serveJobs<J, R>(handle: (job: J) => Promise<R>): void {
  const port = parentPort!
  port.on('message', async ({ index, job }: { index: number; job: J }) => {
    try {
      port.postMessage({ index, result: await handle(job) })
    } catch (error) {
      port.postMessage({
        index,
        error: error instanceof Error ? error.stack : String(error),
      })
    }
  })
}
