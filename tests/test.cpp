#include "../src/gate.cpp"
#include <cassert>
#include <random>
#include <iostream>
int main(){
    Gate g{0,0,120};
    assert(g.step(0,Decision,0,0)==Block);
    assert(g.step(10,Update,1,9)==Advance);
    assert(g.step(130,Decision,0,0)==Allow);
    assert(g.step(131,Update,2,9)==Old && g.state==Silent);
    assert(g.step(132,Decision,0,0)==Block);
    assert(g.step(133,Update,8,11)==Advance && g.state==Ready);
    assert(g.step(134,Update,13,14)==Gap);
    assert(g.step(135,Update,12,12)==Old);
    assert(g.step(136,Update,15,16)==Observe);
    assert(g.step(137,Snapshot,14,14)==RejectSnapshot);
    assert(g.step(138,Decision,0,0)==Block);
    assert(g.step(139,Snapshot,16,16)==Reset);
    assert(g.step(140,Decision,0,0)==Allow);
    // Randomized invariant checks across retries, overlap, gaps and recovery.
    std::mt19937 rng(17);
    Id now=140;
    for(int i=0;i<1000000;++i){
        Gate before=g;
        now+=rng()%180;
        Kind kind=Kind(rng()%4);
        Id a=g.high+rng()%5-2,b=a+rng()%4;
        if(kind==Snapshot)a=b;
        auto result=g.step(now,kind,a,b);
        assert(g.high>=before.high);
        if(before.state==Broken && result!=Reset)assert(g.state==Broken);
        if(result==Allow)assert(before.state==Ready && now-before.fresh<=120);
        if(result==Old)assert(g.fresh==before.fresh);
        if(g.state==Ready)assert(now-g.fresh<=120);
    }
    std::cout<<"Gate tests passed\n";
}
