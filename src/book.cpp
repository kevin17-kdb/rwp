// Fixed storage for a bounded, price-sorted Level 2 book.
// Prices are USDT cents and quantities are 10^-8 BTC units.
using Qty = unsigned long long;
struct Side {
    static constexpr int capacity = 512;
    int count, boundary, prices[capacity];
    Qty sizes[capacity];

    bool set(int price, Qty qty, bool bid) {
        int i=0;
        while(i<count && (bid ? prices[i]>price : prices[i]<price)) ++i;
        if(i<count && prices[i]==price) {
            if(qty) sizes[i]=qty;
            else {
                --count;
                for(int j=i;j<count;++j){
                    prices[j]=prices[j+1];
                    sizes[j]=sizes[j+1];
                }
            }
        } else if(qty) {
            if(count==capacity) return false;
            for(int j=count;j>i;--j){
                prices[j]=prices[j-1];
                sizes[j]=sizes[j-1];
            }
            ++count;
            prices[i]=price;
            sizes[i]=qty;
        }
        return true;
    }
};
static Side sides[2];
static bool overflow;
extern "C" {
void clearBook(){
    overflow=false;
    for(auto &s:sides) s.count=s.boundary=0;
}
void level(int side,int price,double qty){
    if(!sides[side].set(price,Qty(qty),side==0)) overflow=true;
}
void seal(){
    for(auto &s:sides) if(s.count) s.boundary=s.prices[s.count-1];
}
// Unknown levels beyond the last snapshot cannot be assumed empty.
int coverage(){
    if(overflow || sides[0].count<5 || sides[1].count<5) return 0;
    if(sides[0].prices[0]>=sides[1].prices[0]) return 0;
    return sides[0].prices[4]>=sides[0].boundary &&
           sides[1].prices[4]<=sides[1].boundary;
}
int priceAt(int side,int i){ return i<sides[side].count?sides[side].prices[i]:0; }
double sizeAt(int side,int i){ return i<sides[side].count?double(sides[side].sizes[i]):0; }
}
