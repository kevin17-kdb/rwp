#include "../src/gate.cpp"
#include <algorithm>
#include <chrono>
#include <iostream>
#include <random>
#include <vector>
using namespace std;
struct Event {Id time; Kind kind; Id a,b;};
int main(){
    mt19937 rng(73);
    vector<Event> stream;
    Id t=0,h=1;
    for(int i=0;i<1000000;i++){
        t+=90+rng()%35;
        switch(rng()%100){
          case 0: stream.push_back({t,Update,h,h}); break;
          case 1: stream.push_back({t,Snapshot,h,h}); break;
          case 2: h+=2;stream.push_back({t,Update,h,h}); break;
          case 3: stream.push_back({t,Decision,0,0}); break;
          default: ++h;stream.push_back({t,Update,h,h});
        }
    }
    vector<double> batches;
    Id sum=0;
    for(int run=0;run<32;run++){
        Gate g{0,0,120};
        auto start=chrono::steady_clock::now();
        for(auto e:stream)sum+=g.step(e.time,e.kind,e.a,e.b);
        auto ns=chrono::duration<double,nano>(chrono::steady_clock::now()-start).count();
        if(run>=2)batches.push_back(ns/stream.size());
    }
    sort(batches.begin(),batches.end());
    cout<<"Native gate only, 30 x 1M events, batch mean ns/event\nmedian "
        <<(batches[14]+batches[15])/2<<" p95 "<<batches[28]<<" checksum "<<sum<<"\n";
}
