// One instance per sequence domain. All time values are receive-clock ms.
// Caller validates safe integers, nondecreasing times and inclusive ranges.
using Id = unsigned long long;
enum Status { Cold, Ready, Silent, Broken };
enum Kind { Update, Snapshot, Decision, Clock };
enum Outcome { Tick, Advance, Old, Gap, Reset, RejectSnapshot, Allow, Block, Observe };

struct Gate {
    Id high = 0, fresh = 0, budget = 0;
    Status state = Cold;

    Outcome step(Id now, Kind kind, Id first, Id last) {
        if (state == Ready && now - fresh > budget) state = Silent;
        if (kind == Clock) return Tick;
        if (kind == Decision) return state == Ready ? Allow : Block;
        if (kind == Snapshot) {
            if (last < high) return RejectSnapshot;
            high = last;
            fresh = now;
            state = Ready;
            return Reset;
        }
        if (state != Cold && last <= high) return Old;
        bool hole = state != Cold && first > high + 1;
        high = last;
        if (hole) {
            state = Broken;
            return Gap;
        }
        // Forward progress is evidence, but cannot repair lost deltas.
        if (state == Broken) return Observe;
        fresh = now;
        state = Ready;
        return Advance;
    }
};

static Gate monitor;
extern "C" {
void init(double budget) { monitor = Gate{0,0,Id(budget),Cold}; }
int ingest(double time, int kind, double first, double last) {
    return monitor.step(Id(time), Kind(kind), Id(first), Id(last));
}
int status() { return monitor.state; }
double watermark() { return double(monitor.high); }
double freshness() { return double(monitor.fresh); }
}
